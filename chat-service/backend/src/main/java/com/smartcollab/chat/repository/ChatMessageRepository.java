package com.smartcollab.chat.repository;

import com.smartcollab.chat.model.ChatMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, UUID> {

    /** Les derniers messages d'un canal (du plus récent au plus ancien). */
    List<ChatMessage> findByTeamIdAndChannelOrderByCreatedAtDesc(UUID teamId, String channel, Pageable page);

    /** Page plus ancienne : messages créés avant une date (défilement vers le haut). */
    List<ChatMessage> findByTeamIdAndChannelAndCreatedAtBeforeOrderByCreatedAtDesc(UUID teamId, String channel, OffsetDateTime before, Pageable page);

    /** Messages d'une liste de projets pour un canal donné (utilisé pour le résumé des conversations professeur). */
    List<ChatMessage> findByProjectIdInAndChannelOrderByCreatedAtDesc(Collection<UUID> projectIds, String channel);

    /** Messages directs d'un professeur (projectId = professorId). */
    List<ChatMessage> findByProjectIdAndChannelOrderByCreatedAtDesc(UUID projectId, String channel);

    /** Messages directs d'un étudiant (teamId = studentId). */
    List<ChatMessage> findByTeamIdAndChannelOrderByCreatedAtDesc(UUID teamId, String channel);

    Optional<ChatMessage> findByIdAndTeamId(UUID id, UUID teamId);

    Optional<ChatMessage> findByIdAndTeamIdAndChannel(UUID id, UUID teamId, String channel);

    long countByTeamIdAndChannel(UUID teamId, String channel);

    long countByAttachmentKey(String attachmentKey);
}
