import {
  createContext,
  useContext,
  useReducer,
  useState,
  type ReactNode,
  type Dispatch,
} from "react";
import { careReducer, initialState, type CareState, type CareAction } from "./data";
import { translations, en, type Language, type TextKey } from "./translations";
interface Context {
  state: CareState;
  dispatch: Dispatch<CareAction>;
  language: Language;
  setLanguage: (l: Language) => void;
  t: (key: TextKey) => string;
}
const CareContext = createContext<Context | null>(null);
export function CareProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(careReducer, initialState);
  const [language, setLanguage] = useState<Language>("en");
  const t = (key: TextKey) => translations[language][key] ?? en[key];
  return (
    <CareContext.Provider value={{ state, dispatch, language, setLanguage, t }}>
      {children}
    </CareContext.Provider>
  );
}
export function useCare() {
  const context = useContext(CareContext);
  if (!context) throw new Error("CareProvider is required");
  return context;
}
