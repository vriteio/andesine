import { type Accessor, createContext, useContext } from "solid-js";
import type { EditorPeople } from "#editor/client-types";

const PeopleContext = createContext<Accessor<EditorPeople | undefined>>(() => undefined);
const PeopleContextProvider = PeopleContext.Provider;

const usePeople = () => useContext(PeopleContext);

export { PeopleContextProvider, usePeople };
