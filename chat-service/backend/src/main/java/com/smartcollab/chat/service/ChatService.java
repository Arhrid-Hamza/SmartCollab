package com.smartcollab.chat.service;

import com.smartcollab.chat.dto.ChatMessageDto;
import com.smartcollab.chat.dto.TypingEvent;
import com.smartcollab.chat.model.ChatChannel;
import com.smartcollab.chat.model.ChatMessage;
import com.smartcollab.chat.repository.ChatMessageRepository;
import com.smartcollab.chat.security.AuthenticatedUser;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Cœur du chat de groupe : vérifie l'appartenance au groupe, enregistre le message dans chat_db puis le diffuse en temps réel
 * à tous les abonnés du groupe (/topic/projects/{projectId}/teams/{teamId}).
 */
@Service
public class ChatService {

    private static final int MAX_TEXT = 2000;
    private static final long MAX_FILE = 10L * 1024 * 1024; // 10 Mo, comme côté interface
    private static final Map<String, String> TYPES = Map.of(
            "pdf", "application/pdf",
            "doc", "application/msword",
            "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");

    private final ChatMessageRepository messages;
    private final TeamAccessService access;
    private final UserDirectory users;
    private final SimpMessagingTemplate broker;
    private final Path uploads;

    public ChatService(ChatMessageRepository messages, TeamAccessService access, UserDirectory users, SimpMessagingTemplate broker,
                       @Value("${chat.uploads-dir}") String uploadsDir) {
        this.messages = messages;
        this.access = access;
        this.users = users;
        this.broker = broker;
        this.uploads = Path.of(uploadsDir).toAbsolutePath().normalize();
    }

    public static String topic(ChatChannel channel, UUID projectId, UUID teamId) {
        return "/topic/projects/" + projectId + "/teams/" + teamId + suffix(channel);
    }

    private static String suffix(ChatChannel channel) {
        return channel == ChatChannel.PROF ? "/prof" : "";
    }

    /** Message texte (WebSocket ou REST). */
    public ChatMessageDto sendText(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt, String content) {
        access.requireWrite(channel, projectId, teamId, user, jwt);
        String text = cleanText(content);
        if (text.isEmpty()) throw bad("Le message est vide.");
        return publish(save(channel, projectId, teamId, user, jwt, text, null));
    }

    /** Indicateur « en train d'écrire » : réservé aux membres, diffusé sans rien enregistrer. */
    public void typing(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt, boolean typing) {
        access.requireWrite(channel, projectId, teamId, user, jwt);
        String[] names = users.namesOf(user.userId(), jwt);
        broker.convertAndSend(topic(channel, projectId, teamId) + "/typing", new TypingEvent(user.userId(), names[0], names[1], typing));
    }

    /** Message avec pièce jointe PDF / Word (texte facultatif). */
    public ChatMessageDto sendFile(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt, String content, MultipartFile file) {
        access.requireWrite(channel, projectId, teamId, user, jwt);
        String text = cleanText(content);
        if (file == null || file.isEmpty()) throw bad("Fichier vide.");
        if (file.getSize() > MAX_FILE) throw bad("Le fichier dépasse 10 Mo.");
        String name = cleanFileName(file.getOriginalFilename());
        String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        if (!TYPES.containsKey(ext) || !looksLike(ext, file)) {
            throw bad("Seuls les fichiers PDF et Word (.pdf, .doc, .docx) sont acceptés.");
        }
        String key = UUID.randomUUID() + "." + ext; // nom choisi par le serveur : aucun risque de chemin piégé
        try {
            Files.createDirectories(uploads);
            Path target = uploads.resolve(key).normalize();
            if (!target.startsWith(uploads)) throw bad("Nom de fichier invalide.");
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, target);
            }
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Le fichier n'a pas pu être enregistré.");
        }
        return publish(save(channel, projectId, teamId, user, jwt, text.isEmpty() ? null : text,
                new String[]{name, TYPES.get(ext), String.valueOf(file.getSize()), key}));
    }

    /** Historique (du plus ancien au plus récent) : les {limit} derniers messages, ou ceux d'avant la date « before ». */
    public List<ChatMessageDto> history(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt, OffsetDateTime before, int limit) {
        access.requireRead(channel, projectId, teamId, user, jwt);
        PageRequest page = PageRequest.of(0, Math.max(1, Math.min(100, limit)));
        List<ChatMessage> rows = before == null
                ? messages.findByTeamIdAndChannelOrderByCreatedAtDesc(teamId, channel, page)
                : messages.findByTeamIdAndChannelAndCreatedAtBeforeOrderByCreatedAtDesc(teamId, channel, before, page);
        List<ChatMessageDto> out = new ArrayList<>(rows.stream().map(ChatService::toDto).toList());
        Collections.reverse(out);
        return out;
    }

    /** Modifie le texte d'un de MES messages ; la nouvelle version est diffusée sur le même topic (même id). */
    public ChatMessageDto edit(ChatChannel channel, UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt, String content) {
        ChatMessage message = ownMessage(channel, projectId, teamId, messageId, user, jwt);
        String text = cleanText(content);
        if (text.isEmpty() && !message.hasAttachment()) throw bad("Le message est vide.");
        message.edit(text.isEmpty() ? null : text);
        return publish(messages.save(message));
    }

    /** Supprime un de MES messages : texte et fichier effacés. */
    public ChatMessageDto delete(ChatChannel channel, UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt) {
        ChatMessage message = ownMessage(channel, projectId, teamId, messageId, user, jwt);
        String key = message.getAttachmentKey();
        message.erase();
        ChatMessage saved = messages.save(message);
        if (key != null) {
            try {
                Files.deleteIfExists(uploads.resolve(key));
            } catch (IOException ignored) {
                // le fichier n'est plus référencé, donc plus téléchargeable
            }
        }
        return publish(saved);
    }

    private ChatMessage ownMessage(ChatChannel channel, UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt) {
        access.requireWrite(channel, projectId, teamId, user, jwt);
        ChatMessage message = messages.findByIdAndTeamIdAndChannel(messageId, teamId, channel)
                .filter(m -> m.getDeletedAt() == null)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message introuvable."));
        if (!message.getSenderId().equals(user.userId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que vos propres messages.");
        }
        return message;
    }

    public record Download(Resource resource, String name, String type) {}

    /** Fichier joint à un message : réservé aux membres du groupe. */
    public Download attachment(ChatChannel channel, UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt) {
        access.requireRead(channel, projectId, teamId, user, jwt);
        ChatMessage message = messages.findByIdAndTeamIdAndChannel(messageId, teamId, channel)
                .filter(ChatMessage::hasAttachment)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Fichier introuvable."));
        Path file = uploads.resolve(message.getAttachmentKey()).normalize();
        if (!file.startsWith(uploads) || !Files.isReadable(file)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Fichier introuvable.");
        }
        return new Download(new FileSystemResource(file), message.getAttachmentName(), message.getAttachmentType());
    }

    // ---------------------------------------------------------------------------------------------------------------

    private ChatMessage save(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt, String text, String[] file) {
        String[] names = users.namesOf(user.userId(), jwt);
        ChatMessage message = new ChatMessage(projectId, teamId, user.userId(), names[0], names[1], text);
        message.postedIn(channel, user.role());
        if (file != null) message.attach(file[0], file[1], Long.parseLong(file[2]), file[3]);
        return messages.save(message);
    }

    private ChatMessageDto publish(ChatMessage saved) {
        ChatMessageDto dto = toDto(saved);
        broker.convertAndSend(topic(saved.getChannel(), saved.getProjectId(), saved.getTeamId()), dto);
        return dto;
    }

    static ChatMessageDto toDto(ChatMessage m) {
        ChatMessageDto.Attachment attachment = m.hasAttachment()
                ? new ChatMessageDto.Attachment(m.getAttachmentName(), m.getAttachmentType(), m.getAttachmentSize() == null ? 0 : m.getAttachmentSize(),
                "/api/v1/chat/projects/" + m.getProjectId() + "/teams/" + m.getTeamId() + suffix(m.getChannel()) + "/messages/" + m.getId() + "/attachment")
                : null;
        return new ChatMessageDto(m.getId(), m.getProjectId(), m.getTeamId(), m.getSenderId(), m.getSenderFirstName(), m.getSenderLastName(),
                m.getContent(), attachment, m.getCreatedAt(), m.getSenderRole(),
                m.getEditedAt() != null, m.getDeletedAt() != null);
    }

    private static String cleanText(String raw) {
        if (raw == null) return "";
        String text = raw.strip().replaceAll("[\\p{Cntrl}&&[^\\n\\t]]", "");
        if (text.length() > MAX_TEXT) throw bad("Le message dépasse " + MAX_TEXT + " caractères.");
        return text;
    }

    /** Nom d'affichage : sans chemin, sans caractères de contrôle, 120 caractères au plus. */
    private static String cleanFileName(String original) {
        String name = original == null ? "" : original.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).replaceAll("\\p{Cntrl}", "").strip();
        if (name.isEmpty()) name = "fichier";
        return name.length() > 120 ? name.substring(name.length() - 120) : name;
    }

    /** Vérifie le VRAI contenu (pas seulement l'extension) : %PDF, zip « PK » (docx) ou OLE2 (doc). */
    private static boolean looksLike(String ext, MultipartFile file) {
        try (InputStream in = file.getInputStream()) {
            byte[] head = in.readNBytes(8);
            if (head.length < 4) return false;
            return switch (ext) {
                case "pdf" -> head[0] == 0x25 && head[1] == 0x50 && head[2] == 0x44 && head[3] == 0x46;
                case "docx" -> head[0] == 0x50 && head[1] == 0x4b;
                case "doc" -> (head[0] & 0xff) == 0xd0 && (head[1] & 0xff) == 0xcf && (head[2] & 0xff) == 0x11 && (head[3] & 0xff) == 0xe0;
                default -> false;
            };
        } catch (IOException e) {
            return false;
        }
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
