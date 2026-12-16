package com.smartcollab.auth.dto;

import java.util.UUID;

/** Minimal student profile visible to professors at the same campus. */
public record CampusStudentDto(
        UUID id,
        String firstName,
        String lastName,
        String email,
        String matricule,
        String filiere,
        String niveau,
        String groupe,
        String avatarUrl
) {}
