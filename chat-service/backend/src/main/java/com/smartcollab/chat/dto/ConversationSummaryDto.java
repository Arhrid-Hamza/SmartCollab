package com.smartcollab.chat.dto;

import java.util.List;
import java.util.UUID;

public record ConversationSummaryDto(
        UUID projectId,
        UUID teamId,
        long messageCount,
        ChatMessageDto lastMessage
) {
    public record QueryRequest(List<UUID> projectIds) {}
}
