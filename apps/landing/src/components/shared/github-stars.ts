let stars: Promise<number | undefined> | undefined;

const starFormat = new Intl.NumberFormat("en", { notation: "compact" });
// Fetched once per build, for all pages; the count is hidden when GitHub can't be reached in 5 seconds.
const getStars = (): Promise<number | undefined> => {
  stars ??= fetch("https://api.github.com/repos/vriteio/andesine", {
    signal: AbortSignal.timeout(5000)
  })
    .then((response) => (response.ok ? response.json() : undefined))
    .then((repository) => repository?.stargazers_count as number | undefined)
    .catch(() => undefined);

  return stars;
};

export { getStars, starFormat };
