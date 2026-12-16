package com.smartcollab.prof.dto;

import java.util.UUID;

public record MilestoneProgressRequest(UUID milestoneId, String status) {}
