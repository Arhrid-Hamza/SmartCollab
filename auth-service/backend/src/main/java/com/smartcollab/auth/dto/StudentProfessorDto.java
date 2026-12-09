package com.smartcollab.auth.dto;

import java.util.List;
import java.util.UUID;

/** Un professeur qui enseigne à l'étudiant connecté, avec les modules concernés (infos publiques seulement). */
public record StudentProfessorDto(
        UUID id,
        String firstName,
        String lastName,
        String avatarUrl,
        List<String> modules
) {}
