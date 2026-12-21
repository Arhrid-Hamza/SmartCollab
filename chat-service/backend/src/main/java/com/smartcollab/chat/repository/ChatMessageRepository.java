package com.smartcollab.chat.repository;

import com.smartcollab.chat.model.ChatMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, UUID> {

    /** Les derniers messages du groupe (du plus récent au plus ancien). */
    List<ChatMessage> findByTeamIdOrderByCreatedAtDesc(UUID teamId, Pageable page);

    /** Page plus ancienne : messages créés avant une date (défilement vers le haut). */
    List<ChatMessage> findByTeamIdAndCreatedAtBeforeOrderByCreatedAtDesc(UUID teamId, OffsetDateTime before, Pageable page);

    Optional<ChatMessage> findByIdAndTeamId(UUID id, UUID teamId);
}
