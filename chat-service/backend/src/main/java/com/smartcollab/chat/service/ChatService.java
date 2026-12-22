package com.smartcollab.chat.service;

import com.smartcollab.chat.dto.BroadcastRequest;
import com.smartcollab.chat.dto.BroadcastResultDto;
import com.smartcollab.chat.dto.ChatMessageDto;
import com.smartcollab.chat.dto.ConversationSummaryDto;
import com.smartcollab.chat.dto.TypingEvent;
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
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Cœur du chat :
 *  - TEAM      : discussion privée entre étudiants membres d'une équipe (/topic/projects/{p}/teams/{t})
 *  - PROF_TEAM : discussion dédiée entre le professeur propriétaire du projet et les membres de cette équipe
 *                (/topic/projects/{p}/teams/{t}/prof)
 *  - Diffusion : un professeur peut envoyer une note de cours, un TP, une annonce ou un fichier à plusieurs équipes.
 */
@Service
public class ChatService {

    private static final int MAX_TEXT = 2000;
    private static final int MAX_TITLE = 160;
    private static final long MAX_FILE = 20L * 1024 * 1024; // 20 Mo, comme prof-service
    private static final Set<String> VALID_TYPES = Set.of(
            ChatMessage.TYPE_MESSAGE,
            ChatMessage.TYPE_COURSE_NOTE,
            ChatMessage.TYPE_TP_NOTE,
            ChatMessage.TYPE_ANNOUNCEMENT
    );
    private static final Map<String, String> TYPES = Map.of(
            "pdf", "application/pdf",
            "doc", "application/msword",
            "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "ppt", "application/vnd.ms-powerpoint",
            "pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    );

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

    public static String topic(UUID projectId, UUID teamId, String channel) {
        if (ChatMessage.CHANNEL_DIRECT.equals(channel)) {
            return "/topic/direct/" + projectId + "/" + teamId;
        }
        String base = "/topic/projects/" + projectId + "/teams/" + teamId;
        return ChatMessage.CHANNEL_PROF_TEAM.equals(channel) ? base + "/prof" : base;
    }

    /** Message texte (WebSocket ou REST). */
    public ChatMessageDto sendText(UUID projectId, UUID teamId, String channel, AuthenticatedUser user, String jwt,
                                   String content, String messageType, String title) {
        String normalizedChannel = normalizeChannel(channel);
        if (ChatMessage.CHANNEL_PROF_TEAM.equals(normalizedChannel)) access.requireWrite(normalizedChannel, projectId, teamId, user, jwt);
        else access.requireAccess(normalizedChannel, projectId, teamId, user, jwt);
        String text = cleanText(content);
        if (text.isEmpty()) throw bad("Le message est vide.");
        String cleanType = normalizeMessageType(messageType);
        String cleanTitle = cleanTitle(title);
        return publish(save(projectId, teamId, normalizedChannel, cleanType, cleanTitle, user, jwt, text, null));
    }

    /** Indicateur « en train d'écrire » : réservé aux membres du canal, diffusé sans rien enregistrer. */
    public void typing(UUID projectId, UUID teamId, String channel, AuthenticatedUser user, String jwt, boolean typing) {
        String normalizedChannel = normalizeChannel(channel);
        if (ChatMessage.CHANNEL_PROF_TEAM.equals(normalizedChannel)) access.requireWrite(normalizedChannel, projectId, teamId, user, jwt);
        else access.requireAccess(normalizedChannel, projectId, teamId, user, jwt);
        String[] names = users.namesOf(user.userId(), jwt);
        broker.convertAndSend(topic(projectId, teamId, normalizedChannel) + "/typing",
                new TypingEvent(user.userId(), user.role(), names[0], names[1], typing));
    }

    /** Message avec pièce jointe PDF / Word / PowerPoint (texte facultatif). */
    public ChatMessageDto sendFile(UUID projectId, UUID teamId, String channel, AuthenticatedUser user, String jwt,
                                   String content, String messageType, String title, MultipartFile file) {
        String normalizedChannel = normalizeChannel(channel);
        if (ChatMessage.CHANNEL_PROF_TEAM.equals(normalizedChannel)) access.requireWrite(normalizedChannel, projectId, teamId, user, jwt);
        else access.requireAccess(normalizedChannel, projectId, teamId, user, jwt);
        String text = cleanText(content);
        String cleanType = normalizeMessageType(messageType);
        String cleanTitle = cleanTitle(title);
        String[] stored = storeFile(file);
        return publish(save(projectId, teamId, normalizedChannel, cleanType, cleanTitle, user, jwt,
                text.isEmpty() ? null : text, stored));
    }

    /** Diffusion multiple réservée au professeur (note de cours, TP, annonce, PDF) vers des équipes et/ou des étudiants directs. */
    public BroadcastResultDto broadcast(AuthenticatedUser professor, String jwt,
                                        List<BroadcastRequest.Target> targets, List<UUID> studentIds,
                                        String content, String title, String messageType, MultipartFile file) {
        if (professor == null || !"PROFESSOR".equals(professor.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Action réservée aux professeurs.");
        }
        boolean hasTargets = targets != null && !targets.isEmpty();
        boolean hasStudents = studentIds != null && !studentIds.isEmpty();
        if (!hasTargets && !hasStudents) {
            throw bad("Sélectionnez au moins une équipe ou un étudiant destinataire.");
        }
        String text = cleanText(content);
        boolean hasFile = file != null && !file.isEmpty();
        if (text.isEmpty() && !hasFile) {
            throw bad("Ajoutez un message ou une pièce jointe à diffuser.");
        }
        String cleanType = normalizeMessageType(messageType);
        String cleanTitle = cleanTitle(title);
        String[] stored = hasFile ? storeFile(file) : null;

        Set<String> seenTeams = new LinkedHashSet<>();
        List<ChatMessageDto> sent = new ArrayList<>();
        List<BroadcastRequest.Target> failedTeams = new ArrayList<>();
        int sentTeamsCount = 0;

        if (targets != null) {
            for (BroadcastRequest.Target target : targets) {
                if (target == null || target.projectId() == null || target.teamId() == null) continue;
                String dedupe = target.projectId() + ":" + target.teamId();
                if (!seenTeams.add(dedupe)) continue;
                try {
                    access.requireAccess(ChatMessage.CHANNEL_PROF_TEAM, target.projectId(), target.teamId(), professor, jwt);
                    ChatMessage broadcastMessage = save(
                            target.projectId(),
                            target.teamId(),
                            ChatMessage.CHANNEL_PROF_TEAM,
                            cleanType,
                            cleanTitle,
                            professor,
                            jwt,
                            text.isEmpty() ? null : text,
                            stored
                    );
                    broadcastMessage.setBroadcast(true);
                    ChatMessageDto dto = publish(messages.save(broadcastMessage));
                    sent.add(dto);
                    sentTeamsCount++;
                } catch (Exception ex) {
                    failedTeams.add(target);
                }
            }
        }

        Set<UUID> seenStudents = new LinkedHashSet<>();
        List<UUID> failedStudents = new ArrayList<>();
        int sentStudentsCount = 0;

        if (studentIds != null) {
            for (UUID studentId : studentIds) {
                if (studentId == null || !seenStudents.add(studentId)) continue;
                try {
                    ChatMessageDto dto = publish(save(
                            professor.userId(),
                            studentId,
                            ChatMessage.CHANNEL_DIRECT,
                            cleanType,
                            cleanTitle,
                            professor,
                            jwt,
                            text.isEmpty() ? null : text,
                            stored
                    ));
                    sent.add(dto);
                    sentStudentsCount++;
                } catch (Exception ex) {
                    failedStudents.add(studentId);
                }
            }
        }

        return new BroadcastResultDto(
                sentTeamsCount + sentStudentsCount,
                sentTeamsCount,
                sentStudentsCount,
                failedTeams.size() + failedStudents.size(),
                failedTeams,
                failedStudents,
                sent
        );
    }

    /** Résumé des conversations DIRECT pour le professeur connecté ou l'étudiant connecté. */
    public List<ConversationSummaryDto> directSummaries(AuthenticatedUser user) {
        if (user == null || user.userId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentification requise.");
        }
        List<ChatMessage> all;
        if ("PROFESSOR".equals(user.role())) {
            all = messages.findByProjectIdAndChannelOrderByCreatedAtDesc(user.userId(), ChatMessage.CHANNEL_DIRECT);
        } else if ("STUDENT".equals(user.role())) {
            all = messages.findByTeamIdAndChannelOrderByCreatedAtDesc(user.userId(), ChatMessage.CHANNEL_DIRECT);
        } else {
            return List.of();
        }
        Map<String, ChatMessage> latest = new LinkedHashMap<>();
        Map<String, Long> counts = new LinkedHashMap<>();
        for (ChatMessage msg : all) {
            String key = msg.getProjectId() + ":" + msg.getTeamId();
            latest.putIfAbsent(key, msg);
            counts.merge(key, 1L, Long::sum);
        }
        List<ConversationSummaryDto> result = new ArrayList<>();
        for (Map.Entry<String, ChatMessage> entry : latest.entrySet()) {
            ChatMessage last = entry.getValue();
            result.add(new ConversationSummaryDto(
                    last.getProjectId(),
                    last.getTeamId(),
                    counts.getOrDefault(entry.getKey(), 0L),
                    toDto(last)
            ));
        }
        return result;
    }

    /** Historique (du plus ancien au plus récent) : les {limit} derniers messages, ou ceux d'avant « before ». */
    public List<ChatMessageDto> history(UUID projectId, UUID teamId, String channel, AuthenticatedUser user, String jwt,
                                        OffsetDateTime before, int limit) {
        String normalizedChannel = normalizeChannel(channel);
        access.requireAccess(normalizedChannel, projectId, teamId, user, jwt);
        PageRequest page = PageRequest.of(0, Math.max(1, Math.min(100, limit)));
        List<ChatMessage> rows = before == null
                ? messages.findByTeamIdAndChannelOrderByCreatedAtDesc(teamId, normalizedChannel, page)
                : messages.findByTeamIdAndChannelAndCreatedAtBeforeOrderByCreatedAtDesc(teamId, normalizedChannel, before, page);
        List<ChatMessageDto> out = new ArrayList<>(rows.stream().map(ChatService::toDto).toList());
        Collections.reverse(out);
        return out;
    }

    /** A group member may edit only their own message in the student team channel. */
    public ChatMessageDto editTeamMessage(UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user,
                                          String jwt, String content) {
        ChatMessage message = ownTeamMessage(projectId, teamId, messageId, user, jwt);
        String text = cleanText(content);
        if (text.isEmpty() && !message.hasAttachment()) throw bad("Le message est vide.");
        message.edit(text.isEmpty() ? null : text);
        return publish(messages.save(message));
    }

    /** A group member may delete only their own message; the tombstone is broadcast to the group. */
    public ChatMessageDto deleteTeamMessage(UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt) {
        ChatMessage message = ownTeamMessage(projectId, teamId, messageId, user, jwt);
        String key = message.getAttachmentKey();
        message.erase();
        ChatMessage saved = messages.save(message);
        if (key != null) {
            try { Files.deleteIfExists(uploads.resolve(key)); }
            catch (IOException ignored) { /* The cleared database key prevents future downloads. */ }
        }
        return publish(saved);
    }

    private ChatMessage ownTeamMessage(UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt) {
        access.requireAccess(ChatMessage.CHANNEL_TEAM, projectId, teamId, user, jwt);
        ChatMessage message = messages.findByIdAndTeamIdAndChannel(messageId, teamId, ChatMessage.CHANNEL_TEAM)
                .filter(row -> row.getDeletedAt() == null)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message introuvable."));
        if (!message.getSenderId().equals(user.userId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que vos propres messages.");
        }
        return message;
    }

    public ChatMessageDto editProfMessage(UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user,
                                          String jwt, String content) {
        ChatMessage message = ownProfMessage(projectId, teamId, messageId, user, jwt);
        String text = cleanText(content);
        if (text.isEmpty() && !message.hasAttachment()) throw bad("Le message est vide.");
        message.edit(text.isEmpty() ? null : text);
        return publish(messages.save(message));
    }

    /**
     * Professeur : le message est effacé de la base. Leader : comme dans le groupe, la ligne reste (vidée)
     * pour afficher « … a supprimé un message ».
     */
    public ChatMessageDto deleteProfMessage(UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt) {
        ChatMessage message = ownProfMessage(projectId, teamId, messageId, user, jwt);
        String key = message.getAttachmentKey();
        message.erase();
        if ("PROFESSOR".equals(user.role())) messages.delete(message);
        else message = messages.save(message);
        // une diffusion partage le même fichier entre plusieurs groupes : on ne l'efface qu'avec son dernier message
        if (key != null && messages.countByAttachmentKey(key) == 0) {
            try { Files.deleteIfExists(uploads.resolve(key)); }
            catch (IOException ignored) { /* plus aucune ligne ne le référence : il n'est plus téléchargeable */ }
        }
        return publish(message);
    }

    private ChatMessage ownProfMessage(UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt) {
        access.requireWrite(ChatMessage.CHANNEL_PROF_TEAM, projectId, teamId, user, jwt);
        ChatMessage message = messages.findByIdAndTeamIdAndChannel(messageId, teamId, ChatMessage.CHANNEL_PROF_TEAM)
                .filter(row -> row.getDeletedAt() == null && row.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message introuvable."));
        if (!message.getSenderId().equals(user.userId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que vos propres messages.");
        }
        return message;
    }

    /** Résumé des conversations PROF_TEAM des projets du professeur (dernier message + nombre de messages). */
    public List<ConversationSummaryDto> summariesForProfessor(AuthenticatedUser professor, String jwt, List<UUID> projectIds) {
        if (professor == null || !"PROFESSOR".equals(professor.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Action réservée aux professeurs.");
        }
        if (projectIds == null || projectIds.isEmpty()) return List.of();
        List<UUID> owned = projectIds.stream()
                .filter(id -> id != null && access.isProjectOwner(id, professor.userId(), jwt))
                .distinct()
                .toList();
        if (owned.isEmpty()) return List.of();

        List<ChatMessage> all = messages.findByProjectIdInAndChannelOrderByCreatedAtDesc(owned, ChatMessage.CHANNEL_PROF_TEAM);
        Map<String, ChatMessage> latest = new LinkedHashMap<>();
        Map<String, Long> counts = new LinkedHashMap<>();
        for (ChatMessage msg : all) {
            String key = msg.getProjectId() + ":" + msg.getTeamId();
            latest.putIfAbsent(key, msg);
            counts.merge(key, 1L, Long::sum);
        }
        List<ConversationSummaryDto> result = new ArrayList<>();
        for (Map.Entry<String, ChatMessage> entry : latest.entrySet()) {
            ChatMessage last = entry.getValue();
            result.add(new ConversationSummaryDto(
                    last.getProjectId(),
                    last.getTeamId(),
                    counts.getOrDefault(entry.getKey(), 0L),
                    toDto(last)
            ));
        }
        return result;
    }

    public record Download(Resource resource, String name, String type) {}

    /** Fichier joint à un message : réservé aux membres autorisés du canal de ce message. */
    public Download attachment(UUID projectId, UUID teamId, UUID messageId, AuthenticatedUser user, String jwt) {
        ChatMessage message = messages.findByIdAndTeamId(messageId, teamId)
                .filter(ChatMessage::hasAttachment)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Fichier introuvable."));
        access.requireAccess(message.getChannel(), projectId, teamId, user, jwt);
        Path file = uploads.resolve(message.getAttachmentKey()).normalize();
        if (!file.startsWith(uploads) || !Files.isReadable(file)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Fichier introuvable.");
        }
        return new Download(new FileSystemResource(file), message.getAttachmentName(), message.getAttachmentType());
    }

    // ---------------------------------------------------------------------------------------------------------------

    private String[] storeFile(MultipartFile file) {
        if (file == null || file.isEmpty()) throw bad("Fichier vide.");
        if (file.getSize() > MAX_FILE) throw bad("Le fichier dépasse 20 Mo.");
        String name = cleanFileName(file.getOriginalFilename());
        String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        if (!TYPES.containsKey(ext) || !looksLike(ext, file)) {
            throw bad("Seuls les fichiers PDF, Word (.doc, .docx) et PowerPoint (.ppt, .pptx) sont acceptés.");
        }
        String key = UUID.randomUUID() + "." + ext;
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
        return new String[]{name, TYPES.get(ext), String.valueOf(file.getSize()), key};
    }

    private ChatMessage save(UUID projectId, UUID teamId, String channel, String messageType, String title,
                             AuthenticatedUser user, String jwt, String text, String[] file) {
        String[] names = users.namesOf(user.userId(), jwt);
        ChatMessage message = new ChatMessage(projectId, teamId, channel, messageType, title,
                user.userId(), user.role(), names[0], names[1], text);
        if (file != null) message.attach(file[0], file[1], Long.parseLong(file[2]), file[3]);
        return messages.save(message);
    }

    private ChatMessageDto publish(ChatMessage saved) {
        ChatMessageDto dto = toDto(saved);
        broker.convertAndSend(topic(saved.getProjectId(), saved.getTeamId(), saved.getChannel()), dto);
        return dto;
    }

    static ChatMessageDto toDto(ChatMessage m) {
        ChatMessageDto.Attachment attachment = m.hasAttachment()
                ? new ChatMessageDto.Attachment(m.getAttachmentName(), m.getAttachmentType(), m.getAttachmentSize() == null ? 0 : m.getAttachmentSize(),
                "/api/v1/chat/projects/" + m.getProjectId() + "/teams/" + m.getTeamId() + "/messages/" + m.getId() + "/attachment")
                : null;
        return new ChatMessageDto(
                m.getId(),
                m.getProjectId(),
                m.getTeamId(),
                m.getChannel(),
                m.getMessageType(),
                m.getTitle(),
                m.isBroadcast(),
                m.getSenderId(),
                m.getSenderRole(),
                m.getSenderFirstName(),
                m.getSenderLastName(),
                m.getContent(),
                attachment,
                m.getCreatedAt(),
                m.getEditedAt() != null,
                m.getDeletedAt() != null
        );
    }

    public static String normalizeChannel(String raw) {
        if (raw == null || raw.isBlank()) return ChatMessage.CHANNEL_TEAM;
        String value = raw.trim().toUpperCase(Locale.ROOT);
        if (ChatMessage.CHANNEL_DIRECT.equals(value)) {
            return ChatMessage.CHANNEL_DIRECT;
        }
        if (ChatMessage.CHANNEL_PROF_TEAM.equals(value) || "PROF".equals(value)) {
            return ChatMessage.CHANNEL_PROF_TEAM;
        }
        return ChatMessage.CHANNEL_TEAM;
    }

    private static String normalizeMessageType(String raw) {
        if (raw == null || raw.isBlank()) return ChatMessage.TYPE_MESSAGE;
        String value = raw.trim().toUpperCase(Locale.ROOT);
        return VALID_TYPES.contains(value) ? value : ChatMessage.TYPE_MESSAGE;
    }

    private static String cleanTitle(String raw) {
        if (raw == null) return null;
        String cleaned = raw.strip().replaceAll("\\p{Cntrl}", "");
        if (cleaned.isEmpty()) return null;
        return cleaned.length() > MAX_TITLE ? cleaned.substring(0, MAX_TITLE) : cleaned;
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

    /** Vérifie le VRAI contenu (pas seulement l'extension) : %PDF, zip « PK » (docx/pptx) ou OLE2 (doc/ppt). */
    private static boolean looksLike(String ext, MultipartFile file) {
        try (InputStream in = file.getInputStream()) {
            byte[] head = in.readNBytes(8);
            if (head.length < 4) return false;
            return switch (ext) {
                case "pdf" -> head[0] == 0x25 && head[1] == 0x50 && head[2] == 0x44 && head[3] == 0x46;
                case "docx", "pptx" -> head[0] == 0x50 && head[1] == 0x4b;
                case "doc", "ppt" -> (head[0] & 0xff) == 0xd0 && (head[1] & 0xff) == 0xcf && (head[2] & 0xff) == 0x11 && (head[3] & 0xff) == 0xe0;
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
