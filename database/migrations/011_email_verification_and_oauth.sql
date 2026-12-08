ALTER TABLE users
    ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE oauth_identities (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NOT NULL,
    provider VARCHAR(30) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uq_oauth_provider_subject UNIQUE (provider, subject),
    CONSTRAINT uq_oauth_user_provider UNIQUE (user_id, provider),
    CONSTRAINT fk_oauth_identity_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
