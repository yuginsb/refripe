// Icons: Phosphor (thin, drawn strokes), imported one by one to keep the web bundle small.
// Screens keep the short names below (taken from the old icon set); filled variants mark "on" states.
import type { ComponentType } from 'react';

import { useTheme } from '@/theme/ThemeProvider';


type PhosphorProps = { size?: number; color?: string; weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone' };

type Glyph = ComponentType<PhosphorProps>;
// require (not import): the package ships TypeScript sources that don't type-check against our
// react-native-svg; each file is still bundled on its own.
/* eslint-disable @typescript-eslint/no-require-imports */
const AppleLogoIcon: Glyph = require('phosphor-react-native/src/icons/AppleLogo').AppleLogoIcon;
const ArrowClockwiseIcon: Glyph = require('phosphor-react-native/src/icons/ArrowClockwise').ArrowClockwiseIcon;
const ArrowLeftIcon: Glyph = require('phosphor-react-native/src/icons/ArrowLeft').ArrowLeftIcon;
const ArrowRightIcon: Glyph = require('phosphor-react-native/src/icons/ArrowRight').ArrowRightIcon;
const ArrowUpIcon: Glyph = require('phosphor-react-native/src/icons/ArrowUp').ArrowUpIcon;
const ArrowDownIcon: Glyph = require('phosphor-react-native/src/icons/ArrowDown').ArrowDownIcon;
const ArrowsLeftRightIcon: Glyph = require('phosphor-react-native/src/icons/ArrowsLeftRight').ArrowsLeftRightIcon;
const BellIcon: Glyph = require('phosphor-react-native/src/icons/Bell').BellIcon;
const BellSlashIcon: Glyph = require('phosphor-react-native/src/icons/BellSlash').BellSlashIcon;
const CameraIcon: Glyph = require('phosphor-react-native/src/icons/Camera').CameraIcon;
const CaretDownIcon: Glyph = require('phosphor-react-native/src/icons/CaretDown').CaretDownIcon;
const CaretLeftIcon: Glyph = require('phosphor-react-native/src/icons/CaretLeft').CaretLeftIcon;
const CaretRightIcon: Glyph = require('phosphor-react-native/src/icons/CaretRight').CaretRightIcon;
const ChartBarIcon: Glyph = require('phosphor-react-native/src/icons/ChartBar').ChartBarIcon;
const ChatCircleIcon: Glyph = require('phosphor-react-native/src/icons/ChatCircle').ChatCircleIcon;
const ChatsCircleIcon: Glyph = require('phosphor-react-native/src/icons/ChatsCircle').ChatsCircleIcon;
const CheckIcon: Glyph = require('phosphor-react-native/src/icons/Check').CheckIcon;
const ChecksIcon: Glyph = require('phosphor-react-native/src/icons/Checks').ChecksIcon;
const CheckCircleIcon: Glyph = require('phosphor-react-native/src/icons/CheckCircle').CheckCircleIcon;
const CheckSquareIcon: Glyph = require('phosphor-react-native/src/icons/CheckSquare').CheckSquareIcon;
const CircleIcon: Glyph = require('phosphor-react-native/src/icons/Circle').CircleIcon;
const ClockIcon: Glyph = require('phosphor-react-native/src/icons/Clock').ClockIcon;
const CloudSlashIcon: Glyph = require('phosphor-react-native/src/icons/CloudSlash').CloudSlashIcon;
const CreditCardIcon: Glyph = require('phosphor-react-native/src/icons/CreditCard').CreditCardIcon;
const DeviceMobileIcon: Glyph = require('phosphor-react-native/src/icons/DeviceMobile').DeviceMobileIcon;
const DotsNineIcon: Glyph = require('phosphor-react-native/src/icons/DotsNine').DotsNineIcon;
const DotsThreeIcon: Glyph = require('phosphor-react-native/src/icons/DotsThree').DotsThreeIcon;
const DropIcon: Glyph = require('phosphor-react-native/src/icons/Drop').DropIcon;
const EnvelopeIcon: Glyph = require('phosphor-react-native/src/icons/Envelope').EnvelopeIcon;
const ExportIcon: Glyph = require('phosphor-react-native/src/icons/Export').ExportIcon;
const EyeIcon: Glyph = require('phosphor-react-native/src/icons/Eye').EyeIcon;
const EyeSlashIcon: Glyph = require('phosphor-react-native/src/icons/EyeSlash').EyeSlashIcon;
const FileTextIcon: Glyph = require('phosphor-react-native/src/icons/FileText').FileTextIcon;
const FireIcon: Glyph = require('phosphor-react-native/src/icons/Fire').FireIcon;
const FlagIcon: Glyph = require('phosphor-react-native/src/icons/Flag').FlagIcon;
const FunnelIcon: Glyph = require('phosphor-react-native/src/icons/Funnel').FunnelIcon;
const GearIcon: Glyph = require('phosphor-react-native/src/icons/Gear').GearIcon;
const GoogleLogoIcon: Glyph = require('phosphor-react-native/src/icons/GoogleLogo').GoogleLogoIcon;
const HeartIcon: Glyph = require('phosphor-react-native/src/icons/Heart').HeartIcon;
const HourglassIcon: Glyph = require('phosphor-react-native/src/icons/Hourglass').HourglassIcon;
const HouseIcon: Glyph = require('phosphor-react-native/src/icons/House').HouseIcon;
const ImageIcon: Glyph = require('phosphor-react-native/src/icons/Image').ImageIcon;
const ImagesIcon: Glyph = require('phosphor-react-native/src/icons/Images').ImagesIcon;
const InfoIcon: Glyph = require('phosphor-react-native/src/icons/Info').InfoIcon;
const KeyIcon: Glyph = require('phosphor-react-native/src/icons/Key').KeyIcon;
const LightbulbIcon: Glyph = require('phosphor-react-native/src/icons/Lightbulb').LightbulbIcon;
const ListIcon: Glyph = require('phosphor-react-native/src/icons/List').ListIcon;
const LockIcon: Glyph = require('phosphor-react-native/src/icons/Lock').LockIcon;
const MagnifyingGlassIcon: Glyph = require('phosphor-react-native/src/icons/MagnifyingGlass').MagnifyingGlassIcon;
const MapPinIcon: Glyph = require('phosphor-react-native/src/icons/MapPin').MapPinIcon;
const MinusIcon: Glyph = require('phosphor-react-native/src/icons/Minus').MinusIcon;
const MoneyIcon: Glyph = require('phosphor-react-native/src/icons/Money').MoneyIcon;
const MoonIcon: Glyph = require('phosphor-react-native/src/icons/Moon').MoonIcon;
const MopedIcon: Glyph = require('phosphor-react-native/src/icons/Moped').MopedIcon;
const PackageIcon: Glyph = require('phosphor-react-native/src/icons/Package').PackageIcon;
const PencilSimpleIcon: Glyph = require('phosphor-react-native/src/icons/PencilSimple').PencilSimpleIcon;
const PersonIcon: Glyph = require('phosphor-react-native/src/icons/Person').PersonIcon;
const PhoneIcon: Glyph = require('phosphor-react-native/src/icons/Phone').PhoneIcon;
const PlusIcon: Glyph = require('phosphor-react-native/src/icons/Plus').PlusIcon;
const PlusCircleIcon: Glyph = require('phosphor-react-native/src/icons/PlusCircle').PlusCircleIcon;
const ProhibitIcon: Glyph = require('phosphor-react-native/src/icons/Prohibit').ProhibitIcon;
const QuestionIcon: Glyph = require('phosphor-react-native/src/icons/Question').QuestionIcon;
const RadioButtonIcon: Glyph = require('phosphor-react-native/src/icons/RadioButton').RadioButtonIcon;
const ReceiptIcon: Glyph = require('phosphor-react-native/src/icons/Receipt').ReceiptIcon;
const ShareNetworkIcon: Glyph = require('phosphor-react-native/src/icons/ShareNetwork').ShareNetworkIcon;
const ShieldCheckIcon: Glyph = require('phosphor-react-native/src/icons/ShieldCheck').ShieldCheckIcon;
const ShoppingBagIcon: Glyph = require('phosphor-react-native/src/icons/ShoppingBag').ShoppingBagIcon;
const ShoppingBagOpenIcon: Glyph = require('phosphor-react-native/src/icons/ShoppingBagOpen').ShoppingBagOpenIcon;
const SignOutIcon: Glyph = require('phosphor-react-native/src/icons/SignOut').SignOutIcon;
const SlidersHorizontalIcon: Glyph = require('phosphor-react-native/src/icons/SlidersHorizontal').SlidersHorizontalIcon;
const SparkleIcon: Glyph = require('phosphor-react-native/src/icons/Sparkle').SparkleIcon;
const SquareIcon: Glyph = require('phosphor-react-native/src/icons/Square').SquareIcon;
const SquaresFourIcon: Glyph = require('phosphor-react-native/src/icons/SquaresFour').SquaresFourIcon;
const StarIcon: Glyph = require('phosphor-react-native/src/icons/Star').StarIcon;
const StarHalfIcon: Glyph = require('phosphor-react-native/src/icons/StarHalf').StarHalfIcon;
const StorefrontIcon: Glyph = require('phosphor-react-native/src/icons/Storefront').StorefrontIcon;
const SunIcon: Glyph = require('phosphor-react-native/src/icons/Sun').SunIcon;
const TShirtIcon: Glyph = require('phosphor-react-native/src/icons/TShirt').TShirtIcon;
const TagIcon: Glyph = require('phosphor-react-native/src/icons/Tag').TagIcon;
const TrashIcon: Glyph = require('phosphor-react-native/src/icons/Trash').TrashIcon;
const TrendDownIcon: Glyph = require('phosphor-react-native/src/icons/TrendDown').TrendDownIcon;
const UserIcon: Glyph = require('phosphor-react-native/src/icons/User').UserIcon;
const UsersIcon: Glyph = require('phosphor-react-native/src/icons/Users').UsersIcon;
const GiftIcon: Glyph = require('phosphor-react-native/src/icons/Gift').GiftIcon;
const CopyIcon: Glyph = require('phosphor-react-native/src/icons/Copy').CopyIcon;
const WalletIcon: Glyph = require('phosphor-react-native/src/icons/Wallet').WalletIcon;
const WarningCircleIcon: Glyph = require('phosphor-react-native/src/icons/WarningCircle').WarningCircleIcon;
const WhatsappLogoIcon: Glyph = require('phosphor-react-native/src/icons/WhatsappLogo').WhatsappLogoIcon;
const InstagramLogoIcon: Glyph = require('phosphor-react-native/src/icons/InstagramLogo').InstagramLogoIcon;
const TiktokLogoIcon: Glyph = require('phosphor-react-native/src/icons/TiktokLogo').TiktokLogoIcon;
const FacebookLogoIcon: Glyph = require('phosphor-react-native/src/icons/FacebookLogo').FacebookLogoIcon;
const GooglePlayLogoIcon: Glyph = require('phosphor-react-native/src/icons/GooglePlayLogo').GooglePlayLogoIcon;
const CookieIcon: Glyph = require('phosphor-react-native/src/icons/Cookie').CookieIcon;
const XIcon: Glyph = require('phosphor-react-native/src/icons/X').XIcon;
const XCircleIcon: Glyph = require('phosphor-react-native/src/icons/XCircle').XCircleIcon;
/* eslint-enable @typescript-eslint/no-require-imports */

const ICONS = {
  'add': [PlusIcon, false],
  'alert-circle-outline': [WarningCircleIcon, false],
  'arrow-back': [ArrowLeftIcon, false],
  'arrow-forward': [ArrowRightIcon, false],
  'arrow-up': [ArrowUpIcon, false],
  'arrow-down': [ArrowDownIcon, false],
  'bag-check-outline': [ShoppingBagOpenIcon, false],
  'bag-handle': [ShoppingBagIcon, true],
  'bag-handle-outline': [ShoppingBagIcon, false],
  'ban-outline': [ProhibitIcon, false],
  'bicycle-outline': [MopedIcon, false],
  'body': [PersonIcon, true],
  'bulb-outline': [LightbulbIcon, false],
  'camera': [CameraIcon, true],
  'camera-outline': [CameraIcon, false],
  'card-outline': [CreditCardIcon, false],
  'cash-outline': [MoneyIcon, false],
  'chatbubble': [ChatCircleIcon, true],
  'chatbubble-outline': [ChatCircleIcon, false],
  'chatbubbles-outline': [ChatsCircleIcon, false],
  'checkbox': [CheckSquareIcon, true],
  'checkmark': [CheckIcon, false],
  'checkmark-done': [ChecksIcon, false],
  'checkmark-circle': [CheckCircleIcon, true],
  'checkmark-circle-outline': [CheckCircleIcon, false],
  'chevron-back': [CaretLeftIcon, false],
  'chevron-down': [CaretDownIcon, false],
  'chevron-forward': [CaretRightIcon, false],
  'close': [XIcon, false],
  'close-circle': [XCircleIcon, true],
  'close-circle-outline': [XCircleIcon, false],
  'cloud-offline-outline': [CloudSlashIcon, false],
  'create-outline': [PencilSimpleIcon, false],
  'cube-outline': [PackageIcon, false],
  'document-text-outline': [FileTextIcon, false],
  'ellipse-outline': [CircleIcon, false],
  'ellipsis-horizontal': [DotsThreeIcon, false],
  'eye-off-outline': [EyeSlashIcon, false],
  'eye-outline': [EyeIcon, false],
  'flag-outline': [FlagIcon, false],
  'flame-outline': [FireIcon, false],
  'heart': [HeartIcon, true],
  'heart-outline': [HeartIcon, false],
  'help-circle-outline': [QuestionIcon, false],
  'home': [HouseIcon, true],
  'home-outline': [HouseIcon, false],
  'images': [ImagesIcon, true],
  'images-outline': [ImagesIcon, false],
  'image-outline': [ImageIcon, false],
  'key-outline': [KeyIcon, false],
  'keypad-outline': [DotsNineIcon, false],
  'location-outline': [MapPinIcon, false],
  'lock-closed': [LockIcon, true],
  'lock-closed-outline': [LockIcon, false],
  'log-out-outline': [SignOutIcon, false],
  'logo-whatsapp': [WhatsappLogoIcon, false],
  'logo-google': [GoogleLogoIcon, false],
  'logo-apple': [AppleLogoIcon, true],
  'logo-instagram': [InstagramLogoIcon, false],
  'logo-tiktok': [TiktokLogoIcon, false],
  'logo-facebook': [FacebookLogoIcon, false],
  'logo-google-playstore': [GooglePlayLogoIcon, true],
  'cookie-outline': [CookieIcon, false],
  'copy-outline': [CopyIcon, false],
  'gift-outline': [GiftIcon, false],
  'moon-outline': [MoonIcon, false],
  'notifications': [BellIcon, true],
  'notifications-off-outline': [BellSlashIcon, false],
  'notifications-outline': [BellIcon, false],
  'options-outline': [SlidersHorizontalIcon, false],
  'people-outline': [UsersIcon, false],
  'person': [UserIcon, true],
  'person-outline': [UserIcon, false],
  'phone-portrait-outline': [DeviceMobileIcon, false],
  'pricetag': [TagIcon, true],
  'pricetag-outline': [TagIcon, false],
  'radio-button-off': [CircleIcon, false],
  'radio-button-on': [RadioButtonIcon, true],
  'refresh': [ArrowClockwiseIcon, false],
  'remove': [MinusIcon, false],
  'search': [MagnifyingGlassIcon, false],
  'search-outline': [MagnifyingGlassIcon, false],
  'settings-outline': [GearIcon, false],
  'share-outline': [ExportIcon, false],
  'share-social-outline': [ShareNetworkIcon, false],
  'shield-checkmark-outline': [ShieldCheckIcon, false],
  'shirt-outline': [TShirtIcon, false],
  'square-outline': [SquareIcon, false],
  'star': [StarIcon, true],
  'star-half': [StarHalfIcon, true],
  'star-outline': [StarIcon, false],
  'stats-chart-outline': [ChartBarIcon, false],
  'storefront-outline': [StorefrontIcon, false],
  'sunny-outline': [SunIcon, false],
  'swap-horizontal-outline': [ArrowsLeftRightIcon, false],
  'trash-outline': [TrashIcon, false],
  'trending-down-outline': [TrendDownIcon, false],
  'wallet-outline': [WalletIcon, false],
  'water-outline': [DropIcon, false],
  'sparkles-outline': [SparkleIcon, false],
  'time-outline': [ClockIcon, false],
  'add-circle-outline': [PlusCircleIcon, false],
  'information-circle-outline': [InfoIcon, false],
  'mail-outline': [EnvelopeIcon, false],
  'call-outline': [PhoneIcon, false],
  'hourglass-outline': [HourglassIcon, false],
  'receipt-outline': [ReceiptIcon, false],
  'filter-outline': [FunnelIcon, false],
  'grid-outline': [SquaresFourIcon, false],
  'list-outline': [ListIcon, false],
  'menu': [ListIcon, false],
} satisfies Record<string, [Glyph, boolean]>;

export type IconName = keyof typeof ICONS;

/** Light strokes from 20 px, regular below (stays readable), filled for "on" states. */
export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  const [Glyph, filled] = ICONS[name];
  return <Glyph size={size} color={color ?? c.text} weight={filled ? 'fill' : size >= 20 ? 'light' : 'regular'} />;
}
