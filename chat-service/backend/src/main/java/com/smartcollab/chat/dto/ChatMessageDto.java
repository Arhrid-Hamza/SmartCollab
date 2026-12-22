package com.smartcollab.chat.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

/** Message tel que le voit le client (historique REST et diffusion WebSocket). */
public record ChatMessageDto(UUID id, UUID projectId, UUID teamId, UUID senderId, String senderFirstName, String senderLastName,
                             String content, Attachment attachment, OffsetDateTime createdAt, String senderRole,
                             boolean edited, boolean deleted) {

    /** url : chemin REST (avec le JWT) pour télécharger le fichier. */
    public record Attachment(String name, String type, long size, String url) {}
}
