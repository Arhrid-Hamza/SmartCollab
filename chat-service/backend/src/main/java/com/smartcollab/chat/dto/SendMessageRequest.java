package com.smartcollab.chat.dto;

/** Corps d'un message texte envoyé par le client (WebSocket ou REST). */
public record SendMessageRequest(String content, String messageType, String title) {}
