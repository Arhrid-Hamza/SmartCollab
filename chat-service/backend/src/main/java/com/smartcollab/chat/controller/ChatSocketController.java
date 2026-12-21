package com.smartcollab.chat.controller;

import com.smartcollab.chat.dto.SendMessageRequest;
import com.smartcollab.chat.dto.TypingRequest;
import com.smartcollab.chat.model.ChatMessage;
import com.smartcollab.chat.security.StompPrincipal;
import com.smartcollab.chat.service.ChatService;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.util.Map;
import java.util.UUID;

/**
 * Envoi temps réel :
 *  - canal TEAM      : /app/projects/{p}/teams/{t}/send -> /topic/projects/{p}/teams/{t}
 *  - canal PROF_TEAM : /app/projects/{p}/teams/{t}/prof/send -> /topic/projects/{p}/teams/{t}/prof
 */
@Controller
public class ChatSocketController {

    private final ChatService chat;

    public ChatSocketController(ChatService chat) {
        this.chat = chat;
    }

    @MessageMapping("/projects/{projectId}/teams/{teamId}/send")
    public void sendTeam(@DestinationVariable UUID projectId, @DestinationVariable UUID teamId,
                         @Payload SendMessageRequest body, Principal principal) {
        StompPrincipal user = requireUser(principal);
        chat.sendText(projectId, teamId, ChatMessage.CHANNEL_TEAM, user.user(), user.jwt(),
                body == null ? null : body.content(),
                body == null ? null : body.messageType(),
                body == null ? null : body.title());
    }

    @MessageMapping("/projects/{projectId}/teams/{teamId}/typing")
    public void typingTeam(@DestinationVariable UUID projectId, @DestinationVariable UUID teamId,
                           @Payload TypingRequest body, Principal principal) {
        if (principal instanceof StompPrincipal user) {
            chat.typing(projectId, teamId, ChatMessage.CHANNEL_TEAM, user.user(), user.jwt(), body != null && body.typing());
        }
    }

    @MessageMapping("/projects/{projectId}/teams/{teamId}/prof/send")
    public void sendProfTeam(@DestinationVariable UUID projectId, @DestinationVariable UUID teamId,
                             @Payload SendMessageRequest body, Principal principal) {
        StompPrincipal user = requireUser(principal);
        chat.sendText(projectId, teamId, ChatMessage.CHANNEL_PROF_TEAM, user.user(), user.jwt(),
                body == null ? null : body.content(),
                body == null ? null : body.messageType(),
                body == null ? null : body.title());
    }

    @MessageMapping("/projects/{projectId}/teams/{teamId}/prof/typing")
    public void typingProfTeam(@DestinationVariable UUID projectId, @DestinationVariable UUID teamId,
                               @Payload TypingRequest body, Principal principal) {
        if (principal instanceof StompPrincipal user) {
            chat.typing(projectId, teamId, ChatMessage.CHANNEL_PROF_TEAM, user.user(), user.jwt(), body != null && body.typing());
        }
    }

    @MessageMapping("/direct/{professorId}/{studentId}/send")
    public void sendDirect(@DestinationVariable UUID professorId, @DestinationVariable UUID studentId,
                           @Payload SendMessageRequest body, Principal principal) {
        StompPrincipal user = requireUser(principal);
        chat.sendText(professorId, studentId, ChatMessage.CHANNEL_DIRECT, user.user(), user.jwt(),
                body == null ? null : body.content(),
                body == null ? null : body.messageType(),
                body == null ? null : body.title());
    }

    @MessageMapping("/direct/{professorId}/{studentId}/typing")
    public void typingDirect(@DestinationVariable UUID professorId, @DestinationVariable UUID studentId,
                             @Payload TypingRequest body, Principal principal) {
        if (principal instanceof StompPrincipal user) {
            chat.typing(professorId, studentId, ChatMessage.CHANNEL_DIRECT, user.user(), user.jwt(), body != null && body.typing());
        }
    }

    private static StompPrincipal requireUser(Principal principal) {
        if (!(principal instanceof StompPrincipal user)) {
            throw new ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED, "Authentification requise.");
        }
        return user;
    }

    /** Une erreur (message vide, trop long, accès refusé…) revient seulement à l'expéditeur sur /user/queue/errors. */
    @MessageExceptionHandler
    @SendToUser("/queue/errors")
    public Map<String, String> onError(Exception e) {
        String message = e instanceof ResponseStatusException r && r.getReason() != null ? r.getReason() : "Message non envoyé.";
        return Map.of("message", message);
    }
}
