import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { User } from '@metrack/domain';
import { ApiRequestError } from '../src/api/ApiRequestError';
import { Session } from '../src/auth/Session';
import { sessionKey } from '../src/auth/sessionKey';
import NamePanel from '../src/components/NamePanel.vue';
import { Locale } from '../src/i18n/Locale';
import { localeKey } from '../src/i18n/localeKey';
import { fakeApi } from './fakeApi';
import { mountWithApi } from './mountWithApi';

const owner: User = { id: 1, name: 'Owner', email: null, role: 'owner' };

async function open(rename = vi.fn(), language = 'en-GB') {
  const session = new Session(fakeApi({}));
  session.signedIn(owner);
  const { wrapper } = await mountWithApi(
    NamePanel,
    { account: { rename } },
    {},
    { [sessionKey as symbol]: session, [localeKey as symbol]: new Locale([language]) },
  );
  return { wrapper, session };
}

describe('NamePanel', () => {
  it('saves the trimmed name and tells the session', async () => {
    const rename = vi.fn().mockResolvedValue({ ...owner, name: 'Ana' });
    const { wrapper, session } = await open(rename);
    expect(wrapper.find('input').element.value).toBe('Owner');
    await wrapper.find('input').setValue('  Ana ');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(rename).toHaveBeenCalledWith('Ana');
    expect(session.user.value?.name).toBe('Ana');
    expect(wrapper.find('input').element.value).toBe('Ana');
    expect(wrapper.find('[role="status"]').text()).toBe('Name saved.');
  });

  it('does not offer to save a blank name', async () => {
    const { wrapper } = await open();
    await wrapper.find('input').setValue('   ');
    expect(wrapper.find('button').attributes('disabled')).toBeDefined();
    expect(wrapper.find('input').attributes('maxlength')).toBe('80');
  });

  it('explains in Spanish why the server refused a name and keeps the current one', async () => {
    const rename = vi.fn().mockRejectedValue(new ApiRequestError('no', 400, 'invalid_name'));
    const { wrapper, session } = await open(rename, 'es-ES');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').text()).toBe(
      'El nombre debe tener de 1 a 80 caracteres.',
    );
    expect(session.user.value?.name).toBe('Owner');
  });
});
