import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { ApiError, request } from '../../services/api';
import { Button, Card, colors, Empty, Heading, Icon, Logo, s } from '../../components/ui';
import type { Restaurant } from '../../types';
import { Choice, NewStaffAccount, StaffAccountForm } from './StaffAccountForm';
import { StaffAccount, StaffRole, staffRoles } from './staffAccounts';
import RestaurantAdminPanel from './RestaurantAdminPanel';

type StatusFilter = 'all' | 'active' | 'disabled';
type Dialog = { type: 'create' } | { type: 'status'; account: StaffAccount };
type Props = {
  token: string;
  restaurants: Restaurant[];
  onLogout: () => void;
  onSessionExpired: (token: string) => void;
  onRestaurantAdded: (restaurant: Restaurant) => void;
};

export default function AdminScreen({ token, restaurants, onLogout, onSessionExpired, onRestaurantAdded }: Props) {
  const { width, height } = useWindowDimensions();
  const wide = width >= 880;
  const [accounts, setAccounts] = useState<StaffAccount[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [role, setRole] = useState<StaffRole | 'all'>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'staff' | 'restaurants'>('staff');

  const handleError = useCallback((reason: unknown) => {
    if (reason instanceof ApiError && reason.status === 401) {
      onSessionExpired(token);
      return;
    }
    setError(reason instanceof Error ? reason.message : 'Try again.');
  }, [token, onSessionExpired]);

  const loadAccounts = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const staff = await request<StaffAccount[]>('/admin/staff', { token, signal });
      if (!signal?.aborted) setAccounts(staff);
    } catch (reason) {
      if (!signal?.aborted) handleError(reason);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [handleError, token]);

  useEffect(() => {
    const controller = new AbortController();
    void loadAccounts(controller.signal);
    return () => controller.abort();
  }, [loadAccounts]);

  function openDialog(next: Dialog | null) {
    if (working) return;
    setError('');
    setDialog(next);
  }

  async function submitAccount(details: NewStaffAccount) {
    if (working) return;
    setWorking(true);
    setError('');
    try {
      const account = await request<StaffAccount>('/admin/staff', { method: 'POST', token, body: details });
      setAccounts(previous => [...(previous ?? []), account]);
      setSearch('');
      setRole('all');
      setStatus('all');
      setDialog(null);
      setNotice(`${account.name} was added to the staff directory.`);
    } catch (reason) {
      handleError(reason);
    } finally {
      setWorking(false);
    }
  }

  async function updateAccess(account: StaffAccount) {
    if (working) return;
    setWorking(true);
    setError('');
    try {
      const updated = await request<StaffAccount>(`/admin/staff/${account.id}`, {
        method: 'PATCH', token, body: { active: !account.active },
      });
      setAccounts(previous => previous?.map(item => item.id === updated.id ? updated : item) ?? null);
      setDialog(null);
      setNotice(`${updated.name}’s access was ${updated.active ? 'enabled' : 'disabled'}.`);
    } catch (reason) {
      handleError(reason);
    } finally {
      setWorking(false);
    }
  }

  const restaurantNames = new Map(restaurants.map(restaurant => [restaurant.id, restaurant.name]));
  const query = search.trim().toLowerCase();
  const activeCount = accounts?.filter(account => account.active).length ?? 0;
  const totals: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All accounts', count: accounts?.length ?? 0 },
    { key: 'active', label: 'Active', count: activeCount },
    { key: 'disabled', label: 'Disabled', count: (accounts?.length ?? 0) - activeCount },
  ];
  const visible = (accounts ?? []).filter(account => {
    if (status !== 'all' && account.active !== (status === 'active')) return false;
    if (role !== 'all' && account.role !== role) return false;
    return [account.name, account.email, restaurantNames.get(account.restaurantId) ?? account.restaurantId]
      .some(value => value.toLowerCase().includes(query));
  }).sort((left, right) => left.name.localeCompare(right.name));

  const accountToUpdate = dialog?.type === 'status' ? dialog.account : null;

  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={s.between}>
          <Logo/>
          <Button title="Sign out" onPress={onLogout} outline small icon="log-out-outline" disabled={working}/>
        </View>
        <View style={s.row}>
          <Choice label="Staff access" selected={tab === 'staff'} onPress={() => setTab('staff')}/>
          <Choice label="Restaurants" selected={tab === 'restaurants'} onPress={() => setTab('restaurants')}/>
        </View>

        {tab === 'restaurants' ? (
          <RestaurantAdminPanel token={token} restaurants={restaurants} onAdded={onRestaurantAdded}
            onSessionExpired={onSessionExpired}/>
        ) : <>
        <View style={[styles.hero, wide && styles.wideHero]}>
          <View style={styles.heroText}>
            <Text accessibilityRole="header" style={styles.heroTitle}>Staff access</Text>
            <Text style={styles.heroDescription}>Manage staff accounts and restaurant access.</Text>
          </View>
          <Pressable onPress={() => openDialog({ type: 'create' })} accessibilityRole="button" accessibilityLabel="New account"
            accessibilityState={{ disabled: loading }} disabled={loading}
            style={({pressed}) => [styles.createButton, (pressed || loading) && { opacity: 0.7 }]}>
            <Icon name="person-add-outline" size={20}/>
            <Text style={styles.createButtonText}>New account</Text>
          </Pressable>
        </View>

        {accounts && <View style={styles.summary}>
          {totals.map(item => (
            <Pressable key={item.key} accessibilityRole="button"
              accessibilityLabel={`${item.label}, ${item.count}`} accessibilityState={{ selected: status === item.key }}
              onPress={() => setStatus(item.key)} style={[styles.stat, status === item.key && styles.activeStat]}>
              <Text style={styles.statValue}>{item.count}</Text>
              <Text style={s.muted}>{item.label}</Text>
            </Pressable>
          ))}
        </View>}

        {notice !== '' && <View accessibilityLiveRegion="polite" style={styles.notice}>
          <Icon name="checkmark-circle-outline" size={20}/>
          <Text style={[s.body, { flex: 1 }]}>{notice}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" hitSlop={10} onPress={() => setNotice('')}>
            <Icon name="close" size={20}/>
          </Pressable>
        </View>}

        <View style={styles.directory}>
          <View style={s.between}>
            <Text accessibilityRole="header" style={s.h2}>Staff directory</Text>
            <Button title={loading ? 'Refreshing…' : 'Refresh'} icon="refresh-outline" small outline
              onPress={() => void loadAccounts()} disabled={loading || working}/>
          </View>
          {error && !dialog ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

          {accounts && <>
            <View style={styles.search}>
              <Icon name="search-outline" size={21}/>
              <TextInput accessibilityLabel="Search staff" style={styles.searchInput} value={search} onChangeText={setSearch}
                placeholder="Search name, email or restaurant" placeholderTextColor={colors.placeholder} autoCapitalize="none"/>
              {search !== '' && <Pressable accessibilityRole="button" accessibilityLabel="Clear search"
                onPress={() => setSearch('')} hitSlop={10}><Icon name="close-circle-outline" size={22}/></Pressable>}
            </View>
            <View style={styles.filters}>
              <Choice label="All roles" selected={role === 'all'} onPress={() => setRole('all')}/>
              {(Object.keys(staffRoles) as StaffRole[]).map(option => <Choice key={option} label={staffRoles[option]}
                selected={role === option} onPress={() => setRole(option)}/>)}
            </View>
            <Text accessibilityLiveRegion="polite" style={s.muted}>{visible.length} of {accounts.length} accounts</Text>
          </>}

          {!accounts && loading && <ActivityIndicator accessibilityLabel="Loading staff accounts" color={colors.primary}/>}
          {accounts && !loading && visible.length === 0 && (
            accounts.length
              ? <Empty icon="search-outline" title="No matching accounts" body="Try another search or change the filters."/>
              : <Empty icon="people-outline" title="No staff accounts yet" body="Use New account to add your first staff member."/>
          )}

          <View style={[styles.accountList, wide && styles.wideAccountList]}>
            {visible.map(account => (
              <View key={account.id} style={wide ? styles.wideAccount : styles.account}>
                <Card style={styles.accountCard}>
                  <View style={styles.accountHeader}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{account.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.h3}>{account.name}</Text>
                      <Text style={s.muted}>{account.email}</Text>
                    </View>
                    <View style={[styles.badge, !account.active && styles.disabledBadge]}>
                      <Text style={[styles.badgeText, !account.active && styles.disabledBadgeText]}>{account.active ? 'Active' : 'Disabled'}</Text>
                    </View>
                  </View>
                  <View style={styles.accountFooter}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.label}>{staffRoles[account.role]}</Text>
                      <Text style={s.muted}>{restaurantNames.get(account.restaurantId) ?? account.restaurantId}</Text>
                    </View>
                    <Pressable accessibilityRole="button"
                      accessibilityLabel={`${account.active ? 'Disable' : 'Enable'} account for ${account.name}`}
                      onPress={() => openDialog({ type: 'status', account })} disabled={loading || working}
                      style={({pressed}) => [styles.accountAction, pressed && { backgroundColor: colors.soft }]}>
                      <Text style={styles.accountActionText}>{account.active ? 'Disable' : 'Enable'}</Text>
                    </Pressable>
                  </View>
                </Card>
              </View>
            ))}
          </View>
        </View>
        </>}
      </ScrollView>

      {dialog && <Modal visible transparent animationType="fade" onRequestClose={() => openDialog(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
          <View accessibilityViewIsModal style={[styles.dialog, { maxHeight: height * 0.88 }]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.dialogContent}>
              <View style={s.between}>
                <Heading title={dialog.type === 'create' ? 'New staff account' : accountToUpdate?.active ? 'Disable account?' : 'Enable account?'}/>
                <Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={() => openDialog(null)}
                  disabled={working} style={styles.closeButton}><Icon name="close-outline"/></Pressable>
              </View>
              {error !== '' && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              {dialog.type === 'create' ? (
                <StaffAccountForm restaurants={restaurants} busy={working} onSubmit={details => void submitAccount(details)}/>
              ) : accountToUpdate && <>
                <Text style={s.body}>{accountToUpdate.active
                  ? `${accountToUpdate.name} will be signed out and won’t be able to sign in again until their account is enabled.`
                  : `${accountToUpdate.name} will be able to sign in again.`}</Text>
                <View style={styles.dialogActions}>
                  <Button title="Cancel" onPress={() => openDialog(null)} outline small disabled={working}/>
                  <Button title={accountToUpdate.active ? 'Disable account' : 'Enable account'}
                    onPress={() => void updateAccess(accountToUpdate)} small disabled={working}/>
                </View>
              </>}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>}
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32, gap: 20 },
  hero: { backgroundColor: colors.primary, borderRadius: 22, padding: 22, gap: 18 },
  wideHero: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 30 },
  heroText: { gap: 5, flexShrink: 1 },
  heroTitle: { color: colors.surface, fontSize: 32, fontWeight: '800', letterSpacing: -1 },
  heroDescription: { color: colors.soft, fontSize: 16, lineHeight: 23 },
  createButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 46, paddingHorizontal: 16, gap: 10, borderRadius: 11, backgroundColor: colors.surface },
  createButtonText: { fontWeight: '700', fontSize: 15, color: colors.primary },
  summary: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, justifyContent: 'center', gap: 4, padding: 11, backgroundColor: colors.surface, borderWidth: 1, borderRadius: 14, borderColor: colors.line },
  activeStat: { borderColor: colors.primary, backgroundColor: colors.soft },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.primary },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.soft, borderRadius: 12, padding: 12 },
  directory: { gap: 13 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, borderWidth: 1, borderRadius: 13, borderColor: colors.line, backgroundColor: colors.surface },
  searchInput: { flex: 1, minHeight: 48, fontSize: 16, color: colors.ink },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  accountList: { gap: 12 },
  wideAccountList: { flexDirection: 'row', flexWrap: 'wrap' },
  account: { width: '100%' },
  wideAccount: { width: '49%' },
  accountCard: { gap: 12, flex: 1 },
  accountHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  avatar: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft, borderRadius: 12 },
  avatarText: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  badge: { borderRadius: 12, paddingHorizontal: 7, paddingVertical: 4, backgroundColor: colors.soft },
  badgeText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  disabledBadge: { backgroundColor: '#F3ECE8' },
  disabledBadgeText: { color: '#6B5143' },
  accountFooter: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.line, paddingTop: 9 },
  accountAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderRadius: 10, borderColor: colors.line },
  accountActionText: { color: colors.primary, fontWeight: '700' },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,42,34,0.52)', padding: 16 },
  dialog: { width: '100%', maxWidth: 565, backgroundColor: colors.surface, borderRadius: 20, overflow: 'hidden' },
  dialogContent: { gap: 16, padding: 20 },
  closeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 },
  error: { color: '#983149', backgroundColor: '#FBEFF1', padding: 12, borderRadius: 10 },
});
