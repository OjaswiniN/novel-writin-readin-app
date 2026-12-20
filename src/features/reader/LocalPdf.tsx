import {Text} from 'react-native';
import {useAppTheme} from '../../shared/design/AppTheme';
export function LocalPdf(){const {colors}=useAppTheme();return <Text style={{color:colors.muted}}>Personal file import is available in the web app. Native mobile import is not connected yet.</Text>}
