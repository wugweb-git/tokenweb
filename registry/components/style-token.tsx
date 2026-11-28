'use client'

import { Paintbrush } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type StyleTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function StyleToken({ icon: Icon = Paintbrush, ...props }: StyleTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { StyleToken, type StyleTokenProps }
