package com.smartcollab.prof.dto;

import java.time.LocalDateTime;

/** Création / modification d'un projet. status : DRAFT (défaut) | PUBLISHED | ASSIGNED | COMPLETED | ARCHIVED. */
public record ProjectRequest(
        String title,
        String description,
        String status,
        Integer minTeamSize,
        Integer maxTeamSize,
        String academicYear,
        LocalDateTime submissionDeadline
) {}
