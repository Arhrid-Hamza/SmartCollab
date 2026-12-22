package com.smartcollab.student.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.Map;

public record ProjectTeamDto(UUID id, UUID projectId, String name, UUID leaderId, List<UUID> memberIds, OffsetDateTime createdAt,
                             String campus, String niveau, String groupe, String projectTitle,
                             String leaderFirstName, String leaderLastName, String githubUrl,
                             Map<UUID, String> milestoneProgress) {}
