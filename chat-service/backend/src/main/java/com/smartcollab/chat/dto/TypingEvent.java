package com.smartcollab.chat.dto;

import java.util.UUID;

/** « Untel est en train d'écrire » : diffusé au canal, jamais enregistré. */
public record TypingEvent(UUID userId, String role, String firstName, String lastName, boolean typing) {}
