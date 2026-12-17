// Assemble complete, standalone prompts from the same rules shown in the guide.
import source from "./recipes.json" with { type: "json" };

const repository = "https://github.com/Takazudo/zudo-icons/blob/main";

function guide(locale) {
  const { brief, lookup, compare, output, review, ...content } = source[locale];
  const prompt = [
    brief,
    lookup,
    repository + "/site/recipes.json",
    repository + "/contract/design.json",
    output,
    review,
  ].join("\n");
  return { ...content, prompt };
}

function family({ id, references: ids, en, ja }) {
  const references = ids.map((subject) => ({
    id: subject,
    url: `${repository}/contract/staged/${subject}/${id}.json`,
  }));
  function localized(locale, rules) {
    const { brief, compare, output, review } = source[locale];
    const prompt = [
      brief.replace("[family]", id),
      compare,
      ...references.map(({ url }) => url),
      rules.construction,
      rules.avoid,
      repository + "/contract/design.json",
      output,
      review,
      rules.inspect,
    ].join("\n");
    return { ...rules, prompt };
  }
  return { id, references, en: localized("en", en), ja: localized("ja", ja) };
}

export default {
  en: guide("en"),
  ja: guide("ja"),
  families: source.families.map(family),
};
