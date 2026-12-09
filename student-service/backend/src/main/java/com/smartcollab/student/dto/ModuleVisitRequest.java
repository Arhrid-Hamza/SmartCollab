package com.smartcollab.student.dto;

import java.util.UUID;

public record ModuleVisitRequest(UUID professorId, String module) {}
