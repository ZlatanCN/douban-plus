type RatingReadingProps = {
  scale: "/5" | "/10";
  score: number;
};

const RatingReading = ({ scale, score }: RatingReadingProps) => (
  <div class="atv-rating-score-reading">
    <span class="atv-rating-panel-score">{score.toFixed(1)}</span>
    <span class="atv-rating-score-scale">{scale}</span>
  </div>
);

export { RatingReading };
