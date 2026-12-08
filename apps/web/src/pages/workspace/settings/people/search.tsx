const includesText = (text: string | undefined, search: string): boolean => {
  return (text ?? "").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
};

const PERSON_FILTERS = [
  { key: "name", label: "Name", icon: "i-lucide:user" },
  { key: "email", label: "Email", icon: "i-lucide:at-sign" }
];

export { includesText, PERSON_FILTERS };
