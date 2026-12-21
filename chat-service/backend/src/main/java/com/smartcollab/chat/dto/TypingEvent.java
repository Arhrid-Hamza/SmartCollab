package com.smartcollab.chat.dto;

import java.util.UUID;

/** « Untel est en train d'écrire » : diffusé au groupe, jamais enregistré. */
public record TypingEvent(UUID userId, String firstName, String lastName, boolean typing) {}
