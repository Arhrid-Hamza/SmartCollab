package com.smartcollab.chat.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcollab.chat.dto.BroadcastRequest;
import com.smartcollab.chat.dto.BroadcastResultDto;
import com.smartcollab.chat.dto.ChatMessageDto;
import com.smartcollab.chat.dto.ConversationSummaryDto;
import com.smartcollab.chat.dto.SendMessageRequest;
import com.smartcollab.chat.model.ChatMessage;
import com.smartcollab.chat.security.AuthenticatedUser;
import com.smartcollab.chat.service.ChatService;
import org.springframework.core.io.Resource;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** API REST du chat : historique, envoi de secours, pièces jointes, canal Prof↔Équipe, diffusion multiple. */
@RestController
@RequestMapping("/api/v1/chat")
public class ChatRestController {

    private final ChatService chat;
    private final ObjectMapper mapper;

    public ChatRestController(ChatService chat, ObjectMapper mapper) {
        this.chat = chat;
        this.mapper = mapper;
    }

    // ---------- Canal TEAM (étudiants membres uniquement) ----------

    @GetMapping("/projects/{projectId}/teams/{teamId}/messages")
    @PreAuthorize("hasRole('STUDENT')")
    public List<ChatMessageDto> history(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime before,
                                        @RequestParam(defaultValue = "50") int limit,
                                        @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.history(projectId, teamId, ChatMessage.CHANNEL_TEAM, me, jwt(auth), before, limit);
    }

    @PostMapping("/projects/{projectId}/teams/{teamId}/messages")
    @PreAuthorize("hasRole('STUDENT')")
    public ChatMessageDto send(@PathVariable UUID projectId, @PathVariable UUID teamId, @RequestBody SendMessageRequest body,
                               @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.sendText(projectId, teamId, ChatMessage.CHANNEL_TEAM, me, jwt(auth),
                body == null ? null : body.content(),
                body == null ? null : body.messageType(),
                body == null ? null : body.title());
    }

    @PutMapping("/projects/{projectId}/teams/{teamId}/messages/{messageId}")
    @PreAuthorize("hasRole('STUDENT')")
    public ChatMessageDto editTeamMessage(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable UUID messageId,
                                          @RequestBody SendMessageRequest body,
                                          @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.editTeamMessage(projectId, teamId, messageId, me, jwt(auth), body == null ? null : body.content());
    }

    @DeleteMapping("/projects/{projectId}/teams/{teamId}/messages/{messageId}")
    @PreAuthorize("hasRole('STUDENT')")
    public ChatMessageDto deleteTeamMessage(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable UUID messageId,
                                            @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.deleteTeamMessage(projectId, teamId, messageId, me, jwt(auth));
    }

    @PostMapping(value = "/projects/{projectId}/teams/{teamId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('STUDENT')")
    public ChatMessageDto sendFile(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                   @RequestPart("file") MultipartFile file,
                                   @RequestParam(value = "text", required = false) String text,
                                   @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.sendFile(projectId, teamId, ChatMessage.CHANNEL_TEAM, me, jwt(auth), text, null, null, file);
    }

    // ---------- Canal PROF_TEAM (professeur propriétaire + membres de l'équipe uniquement) ----------

    @GetMapping("/projects/{projectId}/teams/{teamId}/prof/messages")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public List<ChatMessageDto> profHistory(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime before,
                                            @RequestParam(defaultValue = "50") int limit,
                                            @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.history(projectId, teamId, ChatMessage.CHANNEL_PROF_TEAM, me, jwt(auth), before, limit);
    }

    @PostMapping("/projects/{projectId}/teams/{teamId}/prof/messages")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ChatMessageDto sendProf(@PathVariable UUID projectId, @PathVariable UUID teamId, @RequestBody SendMessageRequest body,
                                   @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.sendText(projectId, teamId, ChatMessage.CHANNEL_PROF_TEAM, me, jwt(auth),
                body == null ? null : body.content(),
                body == null ? null : body.messageType(),
                body == null ? null : body.title());
    }

    /** Modifier / supprimer un de MES messages de la discussion Prof↔Équipe (professeur ou leader). */
    @PutMapping("/projects/{projectId}/teams/{teamId}/prof/messages/{messageId}")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ChatMessageDto editProfMessage(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable UUID messageId,
                                          @RequestBody SendMessageRequest body,
                                          @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.editProfMessage(projectId, teamId, messageId, me, jwt(auth), body == null ? null : body.content());
    }

    @DeleteMapping("/projects/{projectId}/teams/{teamId}/prof/messages/{messageId}")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ChatMessageDto deleteProfMessage(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable UUID messageId,
                                            @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.deleteProfMessage(projectId, teamId, messageId, me, jwt(auth));
    }

    @PostMapping(value = "/projects/{projectId}/teams/{teamId}/prof/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ChatMessageDto sendProfFile(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                       @RequestPart("file") MultipartFile file,
                                       @RequestParam(value = "text", required = false) String text,
                                       @RequestParam(value = "title", required = false) String title,
                                       @RequestParam(value = "messageType", required = false) String messageType,
                                       @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.sendFile(projectId, teamId, ChatMessage.CHANNEL_PROF_TEAM, me, jwt(auth), text, messageType, title, file);
    }

    // ---------- Canal DIRECT (professeur <-> étudiant, même sans groupe) ----------

    @GetMapping("/direct/{professorId}/students/{studentId}/messages")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public List<ChatMessageDto> directHistory(@PathVariable UUID professorId, @PathVariable UUID studentId,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime before,
                                              @RequestParam(defaultValue = "50") int limit,
                                              @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.history(professorId, studentId, ChatMessage.CHANNEL_DIRECT, me, jwt(auth), before, limit);
    }

    @PostMapping("/direct/{professorId}/students/{studentId}/messages")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ChatMessageDto sendDirect(@PathVariable UUID professorId, @PathVariable UUID studentId, @RequestBody SendMessageRequest body,
                                     @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.sendText(professorId, studentId, ChatMessage.CHANNEL_DIRECT, me, jwt(auth),
                body == null ? null : body.content(),
                body == null ? null : body.messageType(),
                body == null ? null : body.title());
    }

    @PostMapping(value = "/direct/{professorId}/students/{studentId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ChatMessageDto sendDirectFile(@PathVariable UUID professorId, @PathVariable UUID studentId,
                                         @RequestPart("file") MultipartFile file,
                                         @RequestParam(value = "text", required = false) String text,
                                         @RequestParam(value = "title", required = false) String title,
                                         @RequestParam(value = "messageType", required = false) String messageType,
                                         @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.sendFile(professorId, studentId, ChatMessage.CHANNEL_DIRECT, me, jwt(auth), text, messageType, title, file);
    }

    @GetMapping("/direct/summary")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public List<ConversationSummaryDto> directSummary(@AuthenticationPrincipal AuthenticatedUser me) {
        return chat.directSummaries(me);
    }

    // ---------- Téléchargement (commun aux trois canaux, contrôle strict par message.channel) ----------

    @GetMapping("/projects/{projectId}/teams/{teamId}/messages/{messageId}/attachment")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ResponseEntity<Resource> download(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable UUID messageId,
                                             @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        ChatService.Download file = chat.attachment(projectId, teamId, messageId, me, jwt(auth));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.type()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(file.name(), StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(file.resource());
    }

    // ---------- Diffusion multiple & résumé inbox (professeur uniquement) ----------

    @PostMapping("/broadcast")
    @PreAuthorize("hasRole('PROFESSOR')")
    public BroadcastResultDto broadcast(@RequestBody BroadcastRequest body,
                                        @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.broadcast(me, jwt(auth),
                body == null ? null : body.targets(),
                body == null ? null : body.studentIds(),
                body == null ? null : body.content(),
                body == null ? null : body.title(),
                body == null ? null : body.messageType(),
                null);
    }

    @PostMapping(value = "/broadcast/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('PROFESSOR')")
    public BroadcastResultDto broadcastFile(@RequestParam(value = "targets", required = false) String targetsJson,
                                            @RequestParam(value = "studentIds", required = false) String studentIdsJson,
                                            @RequestPart(value = "file", required = false) MultipartFile file,
                                            @RequestParam(value = "text", required = false) String text,
                                            @RequestParam(value = "title", required = false) String title,
                                            @RequestParam(value = "messageType", required = false) String messageType,
                                            @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        List<BroadcastRequest.Target> targets = List.of();
        List<UUID> studentIds = List.of();
        try {
            if (targetsJson != null && !targetsJson.isBlank()) {
                targets = mapper.readValue(targetsJson, new TypeReference<List<BroadcastRequest.Target>>() {});
            }
            if (studentIdsJson != null && !studentIdsJson.isBlank()) {
                studentIds = mapper.readValue(studentIdsJson, new TypeReference<List<UUID>>() {});
            }
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Liste des destinataires invalide.");
        }
        return chat.broadcast(me, jwt(auth), targets, studentIds, text, title, messageType, file);
    }

    @PostMapping("/conversations/summary")
    @PreAuthorize("hasRole('PROFESSOR')")
    public List<ConversationSummaryDto> summaries(@RequestBody ConversationSummaryDto.QueryRequest body,
                                                  @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.summariesForProfessor(me, jwt(auth), body == null ? List.of() : body.projectIds());
    }

    private static String jwt(Authentication auth) {
        return (String) auth.getCredentials();
    }
}
