import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Check, ChevronDown, Search } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Input } from './Input';
import { Modal } from './Modal';
import { Text } from './Text';

export interface SelectOption<T extends string = string> {
  label: string;
  value: T;
  subtitle?: string;
}

export interface SelectProps<T extends string = string> {
  label?: string;
  placeholder?: string;
  value: T | null | undefined;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  searchable?: boolean;
  disabled?: boolean;
  error?: string;
}

export function Select<T extends string = string>({
  label,
  placeholder = 'Select an option',
  value,
  options,
  onChange,
  searchable = false,
  disabled = false,
  error,
}: SelectProps<T>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOption = options.find((opt) => opt.value === value);

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(trimmed) ||
        opt.subtitle?.toLowerCase().includes(trimmed)
    );
  }, [options, query]);

  return (
    <View>
      {label ? (
        <Text variant="label" style={{ marginBottom: theme.spacing[1.5] }}>
          {label}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label || placeholder}
        disabled={disabled}
        onPress={() => {
          setQuery('');
          setOpen(true);
        }}
        style={[
          styles.trigger,
          {
            backgroundColor: theme.semantic.surface,
            borderColor: error ? theme.colors.red[500] : theme.semantic.border,
            borderRadius: theme.radii.lg,
            paddingHorizontal: theme.spacing[3.5],
          },
          disabled && { opacity: 0.6 },
        ]}
      >
        <Text
          variant="bodySmall"
          color={selectedOption ? theme.semantic.textPrimary : theme.semantic.textSubtle}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </Text>
        <ChevronDown size={18} color={theme.semantic.textSubtle} />
      </Pressable>

      {error ? (
        <Text variant="caption" color={theme.colors.red[600]} style={{ marginTop: theme.spacing[1] }}>
          {error}
        </Text>
      ) : null}

      <Modal
        visible={open}
        onClose={() => setOpen(false)}
        title={label || placeholder}
        scrollable={false}
      >
        {searchable ? (
          <Input
            placeholder="Search..."
            value={query}
            onChangeText={setQuery}
            leftIcon={<Search size={16} color={theme.semantic.textSubtle} />}
            containerStyle={{ marginBottom: theme.spacing[3] }}
          />
        ) : null}

        <ScrollView style={{ maxHeight: 320 }}>
          {filteredOptions.length === 0 ? (
            <Text variant="bodySmall" align="center" style={{ paddingVertical: theme.spacing[6] }}>
              No matching options
            </Text>
          ) : (
            filteredOptions.map((item) => {
              const isSelected = item.value === value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.optionRow,
                    {
                      borderRadius: theme.radii.md,
                      paddingHorizontal: theme.spacing[3],
                      paddingVertical: theme.spacing[3],
                      backgroundColor: isSelected
                        ? theme.blue[50]
                        : pressed
                          ? theme.semantic.surfaceSubtle
                          : 'transparent',
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      variant="bodySmall"
                      weight={isSelected ? 'semibold' : 'medium'}
                      color={isSelected ? theme.blue[700] : theme.semantic.textPrimary}
                    >
                      {item.label}
                    </Text>
                    {item.subtitle ? (
                      <Text variant="caption">{item.subtitle}</Text>
                    ) : null}
                  </View>
                  {isSelected ? <Check size={18} color={theme.blue[600]} /> : null}
                </Pressable>
              );
            })
          )}
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderWidth: 1,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
