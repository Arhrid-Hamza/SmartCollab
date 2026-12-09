package com.smartcollab.student.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ModuleVisitDto(UUID professorId, String module, OffsetDateTime lastVisitedAt) {}
