
package com.smartcollab.chat.repository;

import com.smartcollab.chat.model.Message;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface MessageRepository
        extends JpaRepository<Message, UUID> {

    List<Message> findByConversationIdOrderBySentAtAsc(
            UUID conversationId
    );
}
