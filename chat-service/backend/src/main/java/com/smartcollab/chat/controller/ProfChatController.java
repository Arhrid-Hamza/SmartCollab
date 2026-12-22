package com.smartcollab.chat.controller;

import com.smartcollab.chat.dto.ChatMessageDto;
import com.smartcollab.chat.model.ChatChannel;
import com.smartcollab.chat.dto.SendMessageRequest;
import com.smartcollab.chat.security.AuthenticatedUser;
import com.smartcollab.chat.service.ChatService;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** Discussion groupe ↔ professeur : membres en lecture, leader et professeur en écriture (vérifié dans ChatService). */
@RestController
@RequestMapping("/api/v1/chat/projects/{projectId}/teams/{teamId}/prof")
@PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
public class ProfChatController {

    private final ChatService chat;

    public ProfChatController(ChatService chat) {
        this.chat = chat;
    }

    /** Derniers messages (ordre chronologique) ; ?before=2026-12-21T10:00:00Z pour remonter plus loin ; ?limit=50 (max 100). */
    @GetMapping("/messages")
    public List<ChatMessageDto> history(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime before,
                                        @RequestParam(defaultValue = "50") int limit,
                                        @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.history(ChatChannel.PROF, projectId, teamId, me, jwt(auth), before, limit);
    }

    /** Envoi de secours en REST (si le WebSocket est coupé) : le message est quand même diffusé aux abonnés. */
    @PostMapping("/messages")
    public ChatMessageDto send(@PathVariable UUID projectId, @PathVariable UUID teamId, @RequestBody SendMessageRequest body,
                               @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.sendText(ChatChannel.PROF, projectId, teamId, me, jwt(auth), body == null ? null : body.content());
    }

    /** Message avec fichier : multipart « file » (+ « text » facultatif). */
    @PostMapping(value = "/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ChatMessageDto sendFile(@PathVariable UUID projectId, @PathVariable UUID teamId,
                                   @RequestPart("file") MultipartFile file,
                                   @RequestParam(value = "text", required = false) String text,
                                   @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.sendFile(ChatChannel.PROF, projectId, teamId, me, jwt(auth), text, file);
    }

    @PutMapping("/messages/{messageId}")
    public ChatMessageDto edit(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable UUID messageId,
                               @RequestBody SendMessageRequest body,
                               @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.edit(ChatChannel.PROF, projectId, teamId, messageId, me, jwt(auth), body == null ? null : body.content());
    }

    @DeleteMapping("/messages/{messageId}")
    public ChatMessageDto delete(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable UUID messageId,
                                 @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        return chat.delete(ChatChannel.PROF, projectId, teamId, messageId, me, jwt(auth));
    }

    @GetMapping("/messages/{messageId}/attachment")
    public ResponseEntity<Resource> download(@PathVariable UUID projectId, @PathVariable UUID teamId, @PathVariable UUID messageId,
                                             @AuthenticationPrincipal AuthenticatedUser me, Authentication auth) {
        ChatService.Download file = chat.attachment(ChatChannel.PROF, projectId, teamId, messageId, me, jwt(auth));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.type()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(file.name(), StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(file.resource());
    }

    private static String jwt(Authentication auth) {
        return (String) auth.getCredentials();
    }
}
