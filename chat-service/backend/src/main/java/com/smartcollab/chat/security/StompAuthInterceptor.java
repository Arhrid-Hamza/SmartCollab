package com.smartcollab.chat.security;

import com.smartcollab.chat.model.ChatChannel;
import com.smartcollab.chat.service.TeamAccessService;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Sécurité du canal STOMP (la poignée de main WebSocket est publique, tout se joue ici) :
 *  - CONNECT   : JWT obligatoire (en-tête « Authorization: Bearer … »), rôle étudiant ou professeur ;
 *  - /prof     : discussion avec le professeur (mêmes destinations suivies de /prof) ;
 *  - SUBSCRIBE : seulement /topic/projects/{p}/teams/{t} d'un groupe dont on est membre, et /user/queue/errors ;
 *  - SEND      : seulement vers /app/projects/{p}/teams/{t}/send (l'appartenance est revérifiée avant d'enregistrer).
 * Toute infraction renvoie une trame ERROR et ferme la connexion.
 */
@Component
public class StompAuthInterceptor implements ChannelInterceptor {

    private static final String UUID_RE = "([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})";
    private static final Pattern TOPIC = Pattern.compile("^/topic/projects/" + UUID_RE + "/teams/" + UUID_RE + "(/prof)?(?:/typing)?$");
    private static final Pattern SEND = Pattern.compile("^/app/projects/" + UUID_RE + "/teams/" + UUID_RE + "(?:/prof)?/(?:send|typing)$");

    private final JwtService jwtService;
    private final TeamAccessService access;

    public StompAuthInterceptor(JwtService jwtService, TeamAccessService access) {
        this.jwtService = jwtService;
        this.access = access;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) return message;
        StompCommand command = accessor.getCommand();

        if (StompCommand.CONNECT.equals(command)) {
            authenticate(accessor);
        } else if (StompCommand.SUBSCRIBE.equals(command)) {
            authorizeSubscribe(accessor);
        } else if (StompCommand.SEND.equals(command)) {
            authorizeSend(accessor);
        }
        return message;
    }

    private void authenticate(StompHeaderAccessor accessor) {
        String header = accessor.getFirstNativeHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            throw new MessagingException("Authentification requise.");
        }
        String jwt = header.substring(7);
        AuthenticatedUser user;
        try {
            user = jwtService.parse(jwt);
        } catch (Exception e) {
            throw new MessagingException("Jeton invalide ou expiré.");
        }
        if (user.userId() == null || !("STUDENT".equals(user.role()) || "PROFESSOR".equals(user.role()))) {
            throw new MessagingException("Accès réservé aux étudiants et aux professeurs.");
        }
        accessor.setUser(new StompPrincipal(user, jwt));
    }

    private void authorizeSubscribe(StompHeaderAccessor accessor) {
        StompPrincipal principal = activePrincipal(accessor);
        String destination = accessor.getDestination();
        if ("/user/queue/errors".equals(destination)) return;
        Matcher m = destination == null ? null : TOPIC.matcher(destination);
        if (m == null || !m.matches()) {
            throw new MessagingException("Abonnement refusé.");
        }
        UUID projectId = UUID.fromString(m.group(1));
        UUID teamId = UUID.fromString(m.group(2));
        ChatChannel chatChannel = m.group(3) == null ? ChatChannel.GROUP : ChatChannel.PROF;
        if (!access.canRead(chatChannel, projectId, teamId, principal.user(), principal.jwt())) {
            throw new MessagingException("Vous n'avez pas accès à cette discussion.");
        }
    }

    private void authorizeSend(StompHeaderAccessor accessor) {
        activePrincipal(accessor);
        String destination = accessor.getDestination();
        if (destination == null || !SEND.matcher(destination).matches()) {
            throw new MessagingException("Destination refusée.");
        }
    }

    /** Le JWT peut expirer après le CONNECT : on le revérifie à chaque SUBSCRIBE et SEND. */
    private StompPrincipal activePrincipal(StompHeaderAccessor accessor) {
        if (!(accessor.getUser() instanceof StompPrincipal principal)) {
            throw new MessagingException("Authentification requise.");
        }
        try {
            jwtService.parse(principal.jwt());
        } catch (Exception e) {
            throw new MessagingException("Jeton invalide ou expiré.");
        }
        return principal;
    }
}
