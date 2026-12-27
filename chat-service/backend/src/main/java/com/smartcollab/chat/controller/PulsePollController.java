package com.smartcollab.chat.controller;

import com.smartcollab.chat.model.*;
import com.smartcollab.chat.repository.*;
import com.smartcollab.chat.security.AuthenticatedUser;
import com.smartcollab.chat.service.PulseMember;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/v1/chat/pulse/polls")
@PreAuthorize("hasAnyRole('STUDENT','CAMPUS_ADMIN')")
public class PulsePollController {
    public record NewPoll(String question, List<String> options, Instant startAt, Instant endAt,
                          String niveau, String filiere, String groupe, String visibility) {}
    public record Choice(int choice) {}
    public record PollDto(String author, String avatarUrl, Long id, String question, List<String> options, Instant startAt, Instant endAt, String target,
                          String status, Integer myChoice, Integer total, List<Long> counts) {}

    private final com.smartcollab.chat.repository.PulseProfileRepository profiles;
    private final PulsePollRepository polls;
    private final PulseVoteRepository votes;
    private final PulseMember members;
    private final SimpMessagingTemplate broker;

    public PulsePollController(com.smartcollab.chat.repository.PulseProfileRepository profiles, PulsePollRepository polls, PulseVoteRepository votes, PulseMember members, SimpMessagingTemplate broker) {
        this.profiles = profiles;
        this.polls = polls;
        this.votes = votes;
        this.members = members;
        this.broker = broker;
    }

    @GetMapping
    public List<PollDto> list(Authentication auth) {
        PulseMember.Me me = me(auth);
        boolean admin = "CAMPUS_ADMIN".equals(user(auth).role());
        String uid = user(auth).userId().toString();
        return polls.findByCampusOrderByStartAtDesc(me.campus()).stream()
                .filter(p -> admin || (targets(p, me) && !"SCHEDULED".equals(status(p))))
                .map(p -> {
                    List<PulseVote> all = votes.findByPollId(p.id);
                    Integer mine = all.stream().filter(v -> v.voter.equals(uid)).map(v -> v.choice).findFirst().orElse(null);
                    boolean show = admin || ("VOTE".equals(p.visibility) && (mine != null || "CLOSED".equals(status(p))))
                            || ("END".equals(p.visibility) && "CLOSED".equals(status(p)));
                    List<Long> counts = null;
                    if (show) {
                        counts = new ArrayList<>();
                        for (int i = 0; i < p.options.size(); i++) {
                            int k = i;
                            counts.add(all.stream().filter(v -> v.choice == k).count());
                        }
                    }
                    String target = String.join(", ", java.util.stream.Stream.of(p.niveau, p.filiere, p.groupe).filter(Objects::nonNull).toList());
                    String avatar = p.authorId == null ? null : profiles.findById(p.authorId).map(x -> x.avatarUrl).orElse(null);
                    return new PollDto(p.author, avatar, p.id, p.question, p.options, p.startAt, p.endAt, target.isEmpty() ? "Tout le campus" : target,
                            status(p), mine, show ? all.size() : null, counts);
                }).toList();
    }

    @PostMapping
    @PreAuthorize("hasRole('CAMPUS_ADMIN')")
    public void create(@RequestBody NewPoll n, Authentication auth) {
        List<String> options = n.options() == null ? List.of() : n.options().stream().map(String::trim).filter(s -> !s.isEmpty()).distinct().toList();
        if (n.question() == null || n.question().isBlank() || n.question().length() > 255 || options.size() < 2
                || options.stream().anyMatch(s -> s.length() > 255) || n.startAt() == null || n.endAt() == null
                || !n.endAt().isAfter(n.startAt()) || !n.endAt().isAfter(Instant.now())
                || n.visibility() == null || !List.of("VOTE", "END", "NEVER").contains(n.visibility()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sondage invalide");
        PulsePoll p = new PulsePoll();
        PulseMember.Me me = me(auth);
        p.campus = me.campus();
        p.author = me.name();
        p.authorId = user(auth).userId().toString();
        PulseProfile profile = new PulseProfile();
        profile.userId = p.authorId;
        profile.name = p.author;
        profile.avatarUrl = me.avatarUrl();
        profiles.save(profile);
        p.question = n.question().trim();
        p.options = new ArrayList<>(options);
        p.startAt = n.startAt();
        p.endAt = n.endAt();
        p.niveau = blankToNull(n.niveau());
        p.filiere = blankToNull(n.filiere());
        p.groupe = blankToNull(n.groupe());
        p.visibility = n.visibility();
        polls.save(p);
        changed(p.campus);
    }

    @PostMapping("/{id}/vote")
    @PreAuthorize("hasRole('STUDENT')")
    public void vote(@PathVariable("id") Long id, @RequestBody Choice body, Authentication auth) {
        PulseMember.Me me = me(auth);
        PulsePoll p = polls.findById(id).filter(x -> x.campus.equals(me.campus()) && targets(x, me))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!"OPEN".equals(status(p)) || body.choice() < 0 || body.choice() >= p.options.size())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vote impossible");
        PulseVote v = new PulseVote();
        v.pollId = id;
        v.voter = user(auth).userId().toString();
        v.choice = body.choice();
        try {
            votes.saveAndFlush(v);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Vous avez déjà voté");
        }
        changed(me.campus());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('CAMPUS_ADMIN')")
    @org.springframework.transaction.annotation.Transactional
    public void delete(@PathVariable("id") Long id, Authentication auth) {
        String campus = me(auth).campus();
        PulsePoll p = polls.findById(id).filter(x -> x.campus.equals(campus))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        votes.deleteByPollId(id);
        polls.delete(p);
        changed(campus);
    }

    private static boolean targets(PulsePoll p, PulseMember.Me me) {
        return (p.niveau == null || p.niveau.equalsIgnoreCase(me.niveau()))
                && (p.filiere == null || p.filiere.equalsIgnoreCase(me.filiere()))
                && (p.groupe == null || p.groupe.equalsIgnoreCase(me.groupe()));
    }

    private static String status(PulsePoll p) {
        Instant now = Instant.now();
        return now.isBefore(p.startAt) ? "SCHEDULED" : now.isBefore(p.endAt) ? "OPEN" : "CLOSED";
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }
    private void changed(String campus) { broker.convertAndSend("/topic/pulse/" + campus, "changed"); }
    private PulseMember.Me me(Authentication auth) { return members.of((String) auth.getCredentials()); }
    private static AuthenticatedUser user(Authentication auth) { return (AuthenticatedUser) auth.getPrincipal(); }
}
