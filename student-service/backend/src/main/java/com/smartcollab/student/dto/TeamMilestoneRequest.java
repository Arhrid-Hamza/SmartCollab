package com.smartcollab.student.dto;

import java.util.UUID;

public record TeamMilestoneRequest(UUID milestoneId, String status) {}
