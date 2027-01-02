/** For comparing and searching names: lower case and without accents */
export function simplify(text: string) {
    return text
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .trim();
}

/** Every word has to be in the text, in any order */
export function matchesSearch(text: string, search: string) {
    const simpleText = simplify(text);

    return simplify(search)
        .split(/\s+/)
        .every((word) => simpleText.includes(word));
}
