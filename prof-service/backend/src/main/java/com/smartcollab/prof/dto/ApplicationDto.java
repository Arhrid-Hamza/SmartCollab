package com.smartcollab.prof.dto;

import com.smartcollab.prof.model.ApplicationStatus;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.Map;
import java.time.OffsetDateTime;

public record ApplicationDto(UUID id, UUID projectId, String projectTitle, UUID applicantId,
        String applicantName, String applicantEmail, String teamName, List<UUID> memberIds,
        ApplicationStatus status, String decisionNote, OffsetDateTime submittedAt,
        ProjectDto project, Map<UUID, String> milestoneProgress, Map<UUID, OffsetDateTime> memberLastVisitedAt) {}
