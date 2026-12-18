package com.smartcollab.auth.dto;

import java.util.UUID;

/** Camarade de classe d'un étudiant : même campus, même niveau et même groupe. */
public record ClassmateDto(UUID id, String firstName, String lastName, String studentIdentifier, String avatarUrl) {}
