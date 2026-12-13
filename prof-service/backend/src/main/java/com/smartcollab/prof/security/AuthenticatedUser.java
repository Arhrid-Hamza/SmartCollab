package com.smartcollab.prof.security;

import java.util.UUID;

/** Identité lue dans le JWT émis par auth-service (aucun accès à auth_db ici). */
public record AuthenticatedUser(UUID userId, String email, String role, String firstName, String lastName) {
    public String displayName() {
        String name = ((firstName == null ? "" : firstName) + " " + (lastName == null ? "" : lastName)).trim();
        return name.isEmpty() ? email : name;
    }
}
