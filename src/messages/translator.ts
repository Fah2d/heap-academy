import type { _Translator, Messages, NamespaceKeys, NestedKeyOf } from "next-intl";

/**
 * A translator bound to one namespace of the catalog, as `useTranslations` and
 * `getTranslations` return it, for a function that builds words outside a
 * component.
 */
export type Translator<Namespace extends NamespaceKeys<Messages, NestedKeyOf<Messages>>> =
  _Translator<Messages, Namespace>;
