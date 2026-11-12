// Text and TextInput that follow the phone's text-size setting only a little (up to +10%), so a large system font
// doesn't blow the layout apart. Use these instead of react-native's own.
import { Text as RNText, TextInput as RNTextInput } from 'react-native';

export const Text = (props) => <RNText maxFontSizeMultiplier={1.1} {...props} />;
export const TextInput = (props) => <RNTextInput maxFontSizeMultiplier={1.1} {...props} />;
