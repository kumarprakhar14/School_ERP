import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  formatDateIST,
  isNoticeEdited,
  type AcademicCalendarStatusResponse,
  type AuthUser,
  type NoticeItem,
  type Role,
} from '@schoolchakra/shared';
import { Bell, CheckCircle2, Clock, Edit3, Send, Trash2, User, X } from 'lucide-react-native';
import { Badge, Button, Card, Input, Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';

const TARGET_ROLES: { role: Role; label: string }[] = [
  { role: 'TEACHER', label: 'Teachers' },
  { role: 'STUDENT', label: 'Students' },
  { role: 'ACCOUNTS', label: 'Accounts' },
];

export function CalendarStatusPill({
  calendarStatus,
  compactOnBanner = false,
}: {
  calendarStatus: AcademicCalendarStatusResponse | null | undefined;
  compactOnBanner?: boolean;
}) {
  if (!calendarStatus) return null;

  const labelText =
    (calendarStatus.status === 'WORKING' ? 'Working Day' : calendarStatus.status) +
    (calendarStatus.reason ? ` • ${calendarStatus.reason}` : '');

  const variant =
    calendarStatus.status === 'WORKING'
      ? 'success'
      : calendarStatus.status === 'HOLIDAY'
        ? 'danger'
        : 'brand';

  return (
    <View style={compactOnBanner ? { marginBottom: 4 } : { marginBottom: 4 }}>
      <Badge label={labelText} variant={variant} />
    </View>
  );
}

export interface NoticeComposerCardProps {
  title: string;
  setTitle: (v: string) => void;
  content: string;
  setContent: (v: string) => void;
  targetRoles: Role[];
  setTargetRoles: (roles: Role[]) => void;
  posting: boolean;
  onSubmit: () => void;
  editingNoticeId: string | null;
  onCancelEdit: () => void;
  collapsible?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  cardTitle?: string;
  submitLabel?: string;
}

export function NoticeComposerCard({
  title,
  setTitle,
  content,
  setContent,
  targetRoles,
  setTargetRoles,
  posting,
  onSubmit,
  editingNoticeId,
  onCancelEdit,
  collapsible = false,
  isExpanded = true,
  onToggleExpand,
  cardTitle,
  submitLabel,
}: NoticeComposerCardProps) {
  const theme = useTheme();
  const expanded = collapsible ? isExpanded : true;

  const toggleRole = (role: Role) => {
    if (targetRoles.includes(role)) {
      setTargetRoles(targetRoles.filter((r) => r !== role));
    } else {
      setTargetRoles([...targetRoles, role]);
    }
  };

  return (
    <Card>
      <Pressable
        disabled={!collapsible}
        onPress={onToggleExpand}
        style={styles.composerHeader}
      >
        <View style={styles.rowCenter}>
          <Send size={16} color={theme.colors.indigo[600]} />
          <Text variant="body" weight="bold" style={{ marginLeft: 8 }}>
            {editingNoticeId
              ? 'Edit Announcement'
              : (cardTitle ?? 'Dispatch Announcement')}
          </Text>
        </View>
        {collapsible ? (
          <View
            style={[
              styles.collapseChip,
              {
                backgroundColor: theme.colors.indigo[50],
                borderColor: theme.colors.indigo[100],
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <Text variant="caption" weight="bold" color={theme.colors.indigo[600]}>
              {expanded ? 'Collapse' : 'Expand'}
            </Text>
          </View>
        ) : null}
      </Pressable>

      {expanded ? (
        <View style={{ marginTop: 14, gap: 12 }}>
          <Input
            placeholder="Announcement Title"
            value={title}
            onChangeText={setTitle}
          />
          <Input
            placeholder="Write message contents..."
            value={content}
            onChangeText={setContent}
            multiline
            numberOfLines={3}
            style={{ minHeight: 78, textAlignVertical: 'top' }}
          />

          <View>
            <Text variant="caption" weight="bold" color={theme.colors.gray[700]} style={{ marginBottom: 6 }}>
              Target Audience
            </Text>
            <View style={styles.rolesWrap}>
              {TARGET_ROLES.map(({ role, label }) => {
                const selected = targetRoles.includes(role);
                return (
                  <Pressable
                    key={role}
                    onPress={() => toggleRole(role)}
                    style={[
                      styles.roleChip,
                      {
                        borderRadius: theme.radii.md,
                        borderColor: selected ? theme.colors.indigo[600] : theme.colors.gray[200],
                        backgroundColor: selected ? theme.colors.indigo[50] : theme.colors.white,
                      },
                    ]}
                  >
                    <Text
                      variant="caption"
                      weight="bold"
                      color={selected ? theme.colors.indigo[600] : theme.colors.gray[500]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text variant="caption" color={theme.colors.gray[400]} style={{ marginTop: 4, fontSize: 11 }}>
              (Leave all unchecked for Everyone)
            </Text>
          </View>

          <View style={styles.formActions}>
            <Button
              title={
                posting
                  ? editingNoticeId
                    ? 'Updating...'
                    : 'Dispatching...'
                  : editingNoticeId
                    ? 'Update Notice'
                    : (submitLabel ?? 'Dispatch Announcement')
              }
              onPress={onSubmit}
              loading={posting}
              disabled={posting || !title.trim() || !content.trim()}
              leftIcon={<Send size={14} color={theme.colors.white} />}
              style={{ flex: 1 }}
            />
            {editingNoticeId ? (
              <Button
                title="Cancel"
                variant="secondary"
                onPress={onCancelEdit}
                leftIcon={<X size={14} color={theme.colors.gray[700]} />}
              />
            ) : null}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

export interface NoticeBoardCardProps {
  notices: NoticeItem[];
  user: AuthUser | null;
  onEdit: (notice: NoticeItem) => void;
  onDelete: (id: string) => void;
  showEmptyCard?: boolean;
  headerTitle?: string;
}

export function NoticeBoardCard({
  notices,
  user,
  onEdit,
  onDelete,
  showEmptyCard = true,
  headerTitle = 'Published School Notices',
}: NoticeBoardCardProps) {
  const theme = useTheme();

  if (notices.length === 0 && !showEmptyCard) {
    return null;
  }

  return (
    <Card>
      <View
        style={[
          styles.boardHeader,
          { borderBottomColor: theme.colors.gray[100] },
        ]}
      >
        <View style={styles.rowCenter}>
          <Bell size={18} color={theme.blue[600]} />
          <Text variant="body" weight="bold" style={{ marginLeft: 8 }}>
            {headerTitle}
          </Text>
        </View>
        <Text variant="caption" weight="bold" color={theme.colors.gray[400]} style={{ fontSize: 10 }}>
          ALL ANNOUNCEMENTS
        </Text>
      </View>

      {notices.length === 0 ? (
        <View style={styles.emptyNotices}>
          <CheckCircle2 size={36} color={theme.colors.emerald[500]} />
          <Text variant="bodySmall" weight="bold" style={{ marginTop: 10 }}>
            You&apos;re all caught up!
          </Text>
          <Text variant="caption" color={theme.colors.gray[400]} style={{ marginTop: 2 }}>
            No announcements published yet.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {notices.map((notice) => {
            const canManage =
              user?.role === 'ADMIN' || user?.id === notice.createdBy;
            const edited = isNoticeEdited(notice);

            return (
              <View
                key={notice.id}
                style={[
                  styles.noticeCard,
                  {
                    backgroundColor: theme.colors.gray[50],
                    borderColor: theme.colors.gray[100],
                    borderRadius: theme.radii.xl,
                  },
                ]}
              >
                <View style={styles.noticeTopRow}>
                  <Text variant="bodySmall" weight="bold" style={{ flex: 1, marginRight: 8 }}>
                    {notice.title}
                  </Text>
                  <View style={styles.noticeMetaActions}>
                    {notice.targetRoles && notice.targetRoles.length > 0 ? (
                      notice.targetRoles.map((role) => (
                        <Badge
                          key={role}
                          label={`${role}${notice.targetRoles?.length === 1 ? ' ONLY' : ''}`}
                          variant="brand"
                        />
                      ))
                    ) : (
                      <Badge label="EVERYONE" variant="brand" />
                    )}
                    {edited ? <Badge label="Edited" variant="neutral" /> : null}
                  </View>
                </View>

                <Text
                  variant="bodySmall"
                  color={theme.colors.gray[600]}
                  style={{ marginTop: 8, lineHeight: 20 }}
                >
                  {notice.content}
                </Text>

                <View
                  style={[
                    styles.noticeFooter,
                    { borderTopColor: theme.colors.gray[200] },
                  ]}
                >
                  <View style={[styles.rowCenter, { flex: 1, flexWrap: 'wrap', gap: 10 }]}>
                    {notice.author?.name ? (
                      <View style={styles.rowCenter}>
                        <User size={12} color={theme.colors.gray[400]} />
                        <Text variant="caption" color={theme.colors.gray[500]} style={{ marginLeft: 4 }}>
                          {notice.author.name}
                          {notice.author.role ? ` (${notice.author.role})` : ''}
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.rowCenter}>
                      <Clock size={12} color={theme.colors.gray[400]} />
                      <Text variant="caption" color={theme.colors.gray[500]} style={{ marginLeft: 4 }}>
                        {formatDateIST(notice.createdAt, 'datetime')}
                      </Text>
                    </View>
                  </View>

                  {canManage ? (
                    <View style={styles.actionButtons}>
                      <Pressable
                        onPress={() => onEdit(notice)}
                        accessibilityLabel="Edit notice"
                        hitSlop={8}
                        style={[styles.iconBtn, { backgroundColor: theme.blue[50] }]}
                      >
                        <Edit3 size={14} color={theme.blue[600]} />
                      </Pressable>
                      <Pressable
                        onPress={() => onDelete(notice.id)}
                        accessibilityLabel="Delete notice"
                        hitSlop={8}
                        style={[styles.iconBtn, { backgroundColor: theme.colors.red[50] }]}
                      >
                        <Trash2 size={14} color={theme.colors.red[600]} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  composerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  collapseChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  rolesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roleChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
  },
  formActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  boardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    marginBottom: 14,
    borderBottomWidth: 1,
  },
  emptyNotices: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  noticeCard: {
    padding: 14,
    borderWidth: 1,
  },
  noticeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  noticeMetaActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 4,
    maxWidth: '52%',
  },
  noticeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginTop: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 6,
  },
  iconBtn: {
    padding: 7,
    borderRadius: 8,
  },
});
