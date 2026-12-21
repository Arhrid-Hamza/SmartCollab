package com.smartcollab.chat.dto;

import java.util.List;
import java.util.UUID;

public record BroadcastResultDto(
        int sentCount,
        int sentTeams,
        int sentStudents,
        int failedCount,
        List<BroadcastRequest.Target> failedTargets,
        List<UUID> failedStudentIds,
        List<ChatMessageDto> messages
) {}

