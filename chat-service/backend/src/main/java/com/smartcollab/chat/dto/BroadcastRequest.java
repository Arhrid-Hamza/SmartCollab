package com.smartcollab.chat.dto;

import java.util.List;
import java.util.UUID;

public record BroadcastRequest(List<Target> targets, List<UUID> studentIds, String content, String title, String messageType) {
    public record Target(UUID projectId, UUID teamId) {}
}

