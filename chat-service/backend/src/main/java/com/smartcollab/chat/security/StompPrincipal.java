package com.smartcollab.chat.security;

import java.security.Principal;

/** Utilisateur d'une session WebSocket : identité lue dans le JWT + le JWT brut (pour appeler les autres services en son nom). */
public record StompPrincipal(AuthenticatedUser user, String jwt) implements Principal {

    @Override
    public String getName() {
        return user.userId().toString();
    }

    @Override
    public String toString() {
        return "StompPrincipal[" + getName() + "]"; // jamais le JWT dans les logs
    }
}
