-- 17-feedback (D-66). Submissions of the "피드백 to 기획자" survey. Anonymous: no user id, only whether the
-- sender was signed in, so nothing ties a submission to a person and withdrawal (D-63) has nothing to delete here.
CREATE TABLE feedback (
  id          BIGINT      NOT NULL AUTO_INCREMENT,
  signed_in   BOOLEAN     NOT NULL,
  created_at  DATETIME(3) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

-- One row per question answered in a submission (questions left blank have none). Ids come from FeedbackCatalog.
CREATE TABLE feedback_answer (
  feedback_id BIGINT       NOT NULL,
  question    VARCHAR(40)  NOT NULL,
  other_text  VARCHAR(500) NULL,
  PRIMARY KEY (feedback_id, question),
  KEY idx_feedback_answer_question (question),
  CONSTRAINT fk_feedback_answer FOREIGN KEY (feedback_id) REFERENCES feedback(id)
) ENGINE=InnoDB;

-- The ticked choices of one answer (several may be ticked).
CREATE TABLE feedback_choice (
  feedback_id BIGINT      NOT NULL,
  question    VARCHAR(40) NOT NULL,
  choice      VARCHAR(40) NOT NULL,
  PRIMARY KEY (feedback_id, question, choice),
  CONSTRAINT fk_feedback_choice FOREIGN KEY (feedback_id, question) REFERENCES feedback_answer(feedback_id, question)
) ENGINE=InnoDB;
