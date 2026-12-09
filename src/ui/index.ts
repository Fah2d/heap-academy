// The primitives every feature builds screens from (ADR-0014). They take every
// word a person reads as a prop: `ui` imports no messages.
export { Avatar, type AvatarProps } from "./primitives/avatar";
export { Badge, type BadgeProps, type BadgeStatus } from "./primitives/badge";
export { Breadcrumb, type BreadcrumbItem, type BreadcrumbProps } from "./primitives/breadcrumb";
export {
  Button,
  type ButtonProps,
  type ButtonSize,
  type ButtonSurface,
  type ButtonVariant,
} from "./primitives/button";
export { Card, type CardProps, type CardTrack } from "./primitives/card";
export { TrackIcon } from "./primitives/track-icon";
export { SocialIcon, type SocialNetwork } from "./primitives/social-icon";
export {
  CodeBlock,
  type CodeBlockProps,
  type CodeToken,
  type CodeTokenKind,
} from "./primitives/code-block";
export { ConfirmDialog, type ConfirmDialogProps } from "./primitives/confirm-dialog";
export { Container, type ContainerProps } from "./primitives/container";
export { EmptyState, type EmptyStateProps } from "./primitives/empty-state";
export { Field, type FieldProps } from "./primitives/field";
export { Input, type InputProps } from "./primitives/input";
export { LanguageSwitch, type LanguageSwitchProps } from "./primitives/language-switch";
export type { Locale } from "./primitives/locale";
export { textLanguage } from "./primitives/text-language";
export { PageHeader, type PageHeaderProps } from "./primitives/page-header";
export { Pill, type PillProps } from "./primitives/pill";
export { ProgressBar, type ProgressBarProps } from "./primitives/progress-bar";
export { Switch, type SwitchProps } from "./primitives/switch";
export { Select, type SelectChoice, type SelectProps } from "./primitives/select";
export { Textarea, type TextareaProps } from "./primitives/textarea";
export { Dialog, DialogActions, type DialogProps } from "./primitives/dialog";
export { Play } from "./icons";
export { Disclosure, type DisclosureProps } from "./primitives/disclosure";
export {
  ExternalLink,
  type ExternalLinkProps,
  type ExternalLinkVariant,
  Link,
  type LinkProps,
  type LinkVariant,
} from "./primitives/link";
export { LiveRegion } from "./primitives/live-region";
export { Notice, type NoticeKind, type NoticeProps } from "./primitives/notice";
export { Status, type StatusProps, type StatusState } from "./primitives/status";
export { Tabs, type TabItem, type TabsProps } from "./primitives/tabs";
export { Tooltip, type TooltipProps } from "./primitives/tooltip";
export { FieldErrorMessage } from "./primitives/field-error-message";
