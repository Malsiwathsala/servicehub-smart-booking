package com.servicehub.api.user;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
public class UserAccounts {
    public record Account(UUID id, String email, String displayName, Role role, boolean active, Instant createdAt) {
        private static Account from(UserAccount user) {
            return new Account(user.id(), user.email(), user.displayName(), user.role(), user.active(), user.createdAt());
        }
    }

    private final UserAccountRepository repository;
    private final Clock clock;
    private final PasswordEncoder passwords;
    private final String dummyHash;

    UserAccounts(UserAccountRepository repository, Clock clock, PasswordEncoder passwords) {
        this.repository = repository;
        this.clock = clock;
        this.passwords = passwords;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    public Account create(String email, String password, String name, Role role) {
        if (role == Role.ADMIN) {
            throw new IllegalArgumentException("Administrator provisioning requires an operator");
        }
        return Account.from(repository.saveAndFlush(
                new UserAccount(email, passwords.encode(password), name, role, clock.instant())));
    }

    @Transactional
    public Optional<Account> authenticate(String email, String password) {
        UserAccount user = repository.findByEmail(email).orElse(null);
        boolean matches = passwords.matches(password, user == null ? dummyHash : user.passwordHash());
        return user != null && matches && user.active() ? Optional.of(Account.from(user)) : Optional.empty();
    }

    public Optional<Account> findById(UUID id) {
        return repository.findById(id).map(Account::from);
    }
}
