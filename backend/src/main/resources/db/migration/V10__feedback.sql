-- 17-feedback (D-66). Answers to the "피드백 to 기획자" survey. Anonymous: no user id, only whether the
-- sender was signed in, so nothing ties an answer to a person and withdrawal (D-63) has nothing to delete here.
-- One row per answered question; the question and choice ids come from FeedbackCatalog.
CREATE TABLE feedback (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  question    VARCHAR(40)  NOT NULL,
  other_text  VARCHAR(500) NULL,
  signed_in   BOOLEAN      NOT NULL,
  created_at  DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY idx_feedback_question (question, id)
) ENGINE=InnoDB;

-- The ticked choices of one answer (several may be ticked).
CREATE TABLE feedback_choice (
  feedback_id BIGINT      NOT NULL,
  choice      VARCHAR(40) NOT NULL,
  PRIMARY KEY (feedback_id, choice),
  CONSTRAINT fk_feedback_choice FOREIGN KEY (feedback_id) REFERENCES feedback(id)
) ENGINE=InnoDB;
