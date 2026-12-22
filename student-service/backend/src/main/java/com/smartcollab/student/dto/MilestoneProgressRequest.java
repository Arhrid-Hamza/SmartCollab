package com.smartcollab.student.dto;

import java.util.UUID;

public record MilestoneProgressRequest(UUID milestoneId, String status) {}
