package com.smartcollab.prof.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ProjectVisitDto(UUID projectId, UUID studentId, OffsetDateTime lastVisitedAt) {}
