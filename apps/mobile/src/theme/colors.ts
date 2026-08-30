export interface ColorTokens {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  border: string;
  danger: string;
  success: string;
}

// Dark mode is not optional here: it is the mode people ride in at dusk.
export const lightColors: ColorTokens = {
  background: '#FFFFFF',
  surface: '#F4F6F4',
  text: '#12251B',
  textMuted: '#5B6B60',
  primary: '#0B5D3B',
  onPrimary: '#FFFFFF',
  border: '#D9E0DA',
  danger: '#B3261E',
  success: '#1E7A3C',
};

export const darkColors: ColorTokens = {
  background: '#0E1512',
  surface: '#16211B',
  text: '#EAF2ED',
  textMuted: '#9FB0A6',
  primary: '#4FD897',
  onPrimary: '#052014',
  border: '#2A3830',
  danger: '#FF8A80',
  success: '#4FD897',
};
