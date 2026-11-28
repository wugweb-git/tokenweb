'use client'

import { Ruler } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type SizeTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function SizeToken({ icon: Icon = Ruler, ...props }: SizeTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { SizeToken, type SizeTokenProps }
