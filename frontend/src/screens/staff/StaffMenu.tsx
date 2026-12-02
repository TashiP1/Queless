import { useRef, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Asset, Button, Card, colors, Field, Heading, s } from '../../components/ui';
import { reference } from '../../services/api';
import type { MenuItem, NewMenuItem } from '../../types';

type Props = {
  items: MenuItem[];
  busy: boolean;
  addItem: (item: NewMenuItem, onSaved: () => void) => void;
  updateItem: (id: string, changes: Partial<Pick<MenuItem, 'name'|'price'|'available'>>) => void;
};

export default function StaffMenu({ items, busy, addItem, updateItem }: Props) {
  const [adding, setAdding] = useState(false);
  return (
    <View style={{ gap: 15 }}>
      <View style={[s.between, { flexWrap: 'wrap' }]}>
        <Heading title="Restaurant menu"/>
        {!adding && <Button title="Add menu item" icon="add-outline" small disabled={busy} onPress={() => setAdding(true)}/>}
      </View>
      {adding && <NewItemForm busy={busy} addItem={addItem} close={() => setAdding(false)}/>}
      {items.map(item => <MenuEditor key={item.id} item={item} busy={busy} save={changes => updateItem(item.id, changes)}/>)}
    </View>
  );
}

function NewItemForm({ busy, addItem, close }: Pick<Props, 'busy'|'addItem'> & { close: () => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [available, setAvailable] = useState(true);
  const requestId = useRef(reference());
  const numericPrice = Number(price);
  const canSave = name.trim() && category.trim() && price.trim() &&
    Number.isFinite(numericPrice) && numericPrice >= 0 && numericPrice <= 10000;

  return (
    <Card style={{ gap: 14 }}>
      <Heading title="New menu item"/>
      <Field label="Item name" value={name} onChangeText={setName}/>
      <Field label="Description (optional)" value={description} onChangeText={setDescription}/>
      <Field label="Category" value={category} onChangeText={setCategory} placeholder="e.g. Sides"/>
      <Field label="Item price" value={price} onChangeText={setPrice} numeric/>
      <View style={s.between}>
        <Text style={s.label}>Available to order</Text>
        <Switch accessibilityLabel="Available to order" value={available} onValueChange={setAvailable}
          disabled={busy} trackColor={{ true: colors.primary }}/>
      </View>
      <View style={[s.row, { flexWrap: 'wrap' }]}>
        <Button title="Save menu item" small disabled={busy || !canSave} onPress={() => addItem({
          name: name.trim(), description: description.trim(), category: category.trim(),
          price: numericPrice, available, requestId: requestId.current,
        }, close)}/>
        <Button title="Cancel" small outline disabled={busy} onPress={close}/>
      </View>
    </Card>
  );
}

function MenuEditor({ item, busy, save }: {
  item: MenuItem;
  busy: boolean;
  save: (changes: Partial<Pick<MenuItem, 'name'|'price'|'available'>>) => void;
}) {
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState(String(item.price));
  return (
    <Card style={{ gap: 14 }}>
      <View style={s.row}>
        <Asset name={item.image} style={{ height: 65, width: 75, borderRadius: 14 }}/>
        <View style={{ flex: 1 }}>
          <Text style={s.h3}>{item.name}</Text>
          <Text style={s.muted}>{item.category} · {item.available ? 'Available' : 'Unavailable'}</Text>
        </View>
      </View>
      <Field label="Product name" value={name} onChangeText={setName}/>
      <Field label="Price" value={price} onChangeText={setPrice} numeric/>
      <View style={[s.row, { flexWrap: 'wrap' }]}>
        <Button small title="Save" disabled={busy} onPress={() => save({name, price:Number(price)})}/>
        <Button small outline title={item.available ? 'Set unavailable' : 'Make available'} disabled={busy}
          onPress={() => save({available: !item.available})}/>
      </View>
    </Card>
  );
}
