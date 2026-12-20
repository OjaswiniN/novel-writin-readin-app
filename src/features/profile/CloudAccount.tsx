import {offlineLaunchEnabled} from '../../data/offlineLaunch';
import { javaMode } from '../../data/javaCloud';
import { GoogleButton } from './GoogleButton';
import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import { dictionary, adjacencyGraphs } from '@zxcvbn-ts/language-common';
const meter = new ZxcvbnFactory({ dictionary, graphs: adjacencyGraphs, maxLength: 72 });
import { useState } from 'react';
import { Text, View, Platform } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { useAppTheme } from '../../shared/design/AppTheme';
import { Button, Field, row } from '../../shared/design/Controls';
import { typography } from '../../shared/design/theme';
export function CloudAccount({ open = false, entry }: { open?: boolean; entry?: "login"|"signup" }) {
  const { cloud } = useApp();
  const { colors: c } = useAppTheme();
  const [name, setName] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState('');
  const [busy, setBusy] = useState(false),
    [expanded, setExpanded] = useState(open);
  const [create, setCreate] = useState(entry==='signup');
  const [reactivate,setReactivate]=useState(false);
  const size = Array.from(password).length;
  const score = create && password ? meter.check(password, [name]).score : 0;
  const minimum=javaMode?12:8;
  const strength = size < minimum || score < 2 ? 'Weak' : score < 4 ? 'Fair' : 'Strong';
  async function login(create: boolean, credential?: string) {
    setBusy(true);
    setError('');
    try {
      await cloud.login(name, password, create, credential, reactivate);
      setName('');
      setPassword('');
      setExpanded(false);
      setCreate(false);
      setReactivate(false);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <View
      style={{
        gap: 14,
        width: '100%',
        maxWidth: expanded && !cloud.session ? 510 : undefined,
        alignSelf: 'center',
        ...(expanded && !cloud.session
          ? {
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.border,
              borderRadius: 20,
              padding: entry?24:16,
            }
          : {}),
      }}
    >
      <View style={[row, { justifyContent: 'space-between' }]}>
        <Text
          style={[
            expanded && !cloud.session ? typography.heading : typography.caption,
            { color: c.ink, flexShrink: 1 },
          ]}
        >
          {cloud.session
            ? '@' + cloud.session.name + ' · Cloud library'
            : expanded
              ? reactivate
                ? 'Reactivate your account'
                : create
                ? 'Create your account'
                : 'Welcome back'
              : 'Guest mode'}
        </Text>
        {cloud.session ? (
          <Button secondary label="Sign out" onPress={() => void cloud.logout()} />
        ) : (
          <Button
            secondary
            label={expanded ? 'Cancel' : 'Connect account'}
            onPress={() => {
              if(entry){window.location.assign('/');return;}
              setExpanded(!expanded);
              setPassword('');
              setError('');
            }}
          />
        )}
      </View>
      {cloud.offline && <Text style={{ color: c.muted }}>Catalog unavailable. Check your connection.</Text>}
      {expanded && !cloud.session && (
        <>
          <Text style={{ color: c.ink }}>
            Save stories, sync your reading progress and keep drafts private.
          </Text>
          <Field
            label="Username"
            placeholder="Letters, numbers or underscores"
            value={name}
            autoCapitalize="none"
            onChangeText={setName}
          />
          <Field
            label="Password"
            placeholder={javaMode?"At least 12 characters":"At least 8 characters"}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          {create && !!password && (
            <View style={{ gap: 6 }}>
              <View style={{ height: 4, backgroundColor: c.border }}>
                <View
                  style={{
                    height: 4,
                    width: strength === 'Weak' ? '30%' : strength === 'Fair' ? '65%' : '100%',
                    backgroundColor:
                      strength === 'Weak' ? '#D34A50' : strength === 'Fair' ? '#BC861B' : '#209768',
                  }}
                />
              </View>
              <Text accessibilityLiveRegion="polite" style={{ color: c.ink }}>
                {strength}
                {size < minimum ? ' · Minimum '+minimum+' characters' : ''}
              </Text>
            </View>
          )}
          <View style={row}>
            <Button
              disabled={busy || !name || size < minimum || size > (javaMode?72:256)}
              label={reactivate?'Reactivate account':create ? 'Create account' : 'Sign in'}
              onPress={() => void login(create)}
            />
            <Button
              secondary
              disabled={busy}
              label={create||reactivate ? 'Use existing account' : 'Sign up'}
              onPress={() => {
                setReactivate(false);
                setCreate(reactivate?false:!create);
                setError('');
              }}
            />
          </View>
          {javaMode&&!reactivate&&!create&&<Button secondary disabled={busy} label="Reactivate a deactivated account" onPress={()=>{setReactivate(true);setCreate(false);setError('')}}/>}
          {javaMode&&Platform.OS==='web'&&offlineLaunchEnabled()&&<Button secondary label="Open offline library" onPress={()=>window.location.assign(window.location.pathname+'?mode=offline')}/>}
          {!javaMode&&<GoogleButton onToken={(token) => void login(false, token)} onError={setError} />}
          <Text style={[typography.caption, { color: c.muted }]}>
            {javaMode?'This session ends on reload. Sign in to read the live catalog.':'This session ends on reload. You can read without signing in.'}
          </Text>
          {!!error && (
            <Text accessibilityRole="alert" style={{ color: c.ink }}>
              {error}
            </Text>
          )}
        </>
      )}
    </View>
  );
}
