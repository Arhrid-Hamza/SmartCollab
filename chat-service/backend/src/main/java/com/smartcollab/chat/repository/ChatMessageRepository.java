package com.smartcollab.chat.repository;

import com.smartcollab.chat.model.ChatChannel;
import com.smartcollab.chat.model.ChatMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, UUID> {

    /** Les derniers messages du groupe (du plus récent au plus ancien). */
    List<ChatMessage> findByTeamIdAndChannelOrderByCreatedAtDesc(UUID teamId, ChatChannel channel, Pageable page);

    /** Page plus ancienne : messages créés avant une date (défilement vers le haut). */
    List<ChatMessage> findByTeamIdAndChannelAndCreatedAtBeforeOrderByCreatedAtDesc(UUID teamId, ChatChannel channel,
                                                                         OffsetDateTime before, Pageable page);

    Optional<ChatMessage> findByIdAndTeamIdAndChannel(UUID id, UUID teamId, ChatChannel channel);
}
