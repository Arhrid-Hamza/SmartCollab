package com.smartcollab.prof.dto;

import com.smartcollab.prof.model.ProjectStatus;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.List;

public record ProjectDto(
        UUID id,
        String title,
        String description,
        UUID professorId,
        ProjectStatus status,
        int minTeamSize,
        int maxTeamSize,
        String academicYear,
        LocalDateTime submissionDeadline,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt,
        List<RequirementDto> requirements,
        List<MilestoneDto> milestones,
        String descriptionPdfName,
        List<String> tasks,
        String targetNiveau,
        String targetFiliere,
        String targetGroupe
) {}
