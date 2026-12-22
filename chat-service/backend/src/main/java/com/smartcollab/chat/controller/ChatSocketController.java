package com.smartcollab.chat.controller;

import com.smartcollab.chat.dto.SendMessageRequest;
import com.smartcollab.chat.dto.TypingRequest;
import com.smartcollab.chat.security.StompPrincipal;
import com.smartcollab.chat.model.ChatChannel;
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
 * Envoi d'un message texte en temps réel : le client publie sur /app/projects/{projectId}/teams/{teamId}/send
 * avec { "content": "..." } ; tous les membres abonnés à /topic/projects/{projectId}/teams/{teamId} reçoivent le message enregistré.
 */
@Controller
public class ChatSocketController {

    private final ChatService chat;

    public ChatSocketController(ChatService chat) {
        this.chat = chat;
    }

    @MessageMapping("/projects/{projectId}/teams/{teamId}/send")
    public void send(@DestinationVariable UUID projectId, @DestinationVariable UUID teamId,
                     @Payload SendMessageRequest body, Principal principal) {
        if (!(principal instanceof StompPrincipal user)) {
            throw new ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED, "Authentification requise.");
        }
        chat.sendText(ChatChannel.GROUP, projectId, teamId, user.user(), user.jwt(), body == null ? null : body.content());
    }

    @MessageMapping("/projects/{projectId}/teams/{teamId}/typing")
    public void typing(@DestinationVariable UUID projectId, @DestinationVariable UUID teamId,
                       @Payload TypingRequest body, Principal principal) {
        if (principal instanceof StompPrincipal user) {
            chat.typing(ChatChannel.GROUP, projectId, teamId, user.user(), user.jwt(), body != null && body.typing());
        }
    }

    @MessageMapping("/projects/{projectId}/teams/{teamId}/prof/send")
    public void sendToProf(@DestinationVariable UUID projectId, @DestinationVariable UUID teamId,
                           @Payload SendMessageRequest body, Principal principal) {
        if (!(principal instanceof StompPrincipal user)) {
            throw new ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED, "Authentification requise.");
        }
        chat.sendText(ChatChannel.PROF, projectId, teamId, user.user(), user.jwt(), body == null ? null : body.content());
    }

    @MessageMapping("/projects/{projectId}/teams/{teamId}/prof/typing")
    public void typingToProf(@DestinationVariable UUID projectId, @DestinationVariable UUID teamId,
                             @Payload TypingRequest body, Principal principal) {
        if (principal instanceof StompPrincipal user) {
            chat.typing(ChatChannel.PROF, projectId, teamId, user.user(), user.jwt(), body != null && body.typing());
        }
    }

    /** Une erreur (message vide, trop long, pas membre…) revient seulement à l'expéditeur sur /user/queue/errors. */
    @MessageExceptionHandler
    @SendToUser(value = "/queue/errors", broadcast = false) // seulement la connexion qui a envoyé
    public Map<String, String> onError(Exception e) {
        String message = e instanceof ResponseStatusException r && r.getReason() != null ? r.getReason() : "Message non envoyé.";
        return Map.of("message", message);
    }
}
